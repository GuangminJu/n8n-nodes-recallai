import type { ApiToken } from '../domain/ApiToken';
import { isPlainObject } from '../domain/Result';

export type RecallErrorKind =
	| 'bad_request'
	| 'unauthorized'
	| 'insufficient_balance'
	| 'waf_blocked'
	| 'not_found'
	| 'method_not_allowed'
	| 'conflict'
	| 'rate_limited'
	| 'server_overloaded'
	| 'adhoc_pool_exhausted'
	| 'http_error'
	| 'network_error'
	| 'invalid_response';

export interface RecallFailure {
	readonly kind: RecallErrorKind;
	readonly statusCode?: number;
	readonly message: string;
	readonly errorCode?: string;
	readonly retryAfterSeconds?: number;
	readonly detail?: string;
}

function parseRetryAfterSeconds(headers: Readonly<Record<string, string>>): number | undefined {
	const raw = headers['retry-after'];
	if (raw === undefined || raw.trim().length === 0) {
		return undefined;
	}
	const trimmed = raw.trim();
	if (/^\d+$/.test(trimmed)) {
		const seconds = Number(trimmed);
		return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
	}
	const dateMs = Date.parse(trimmed);
	if (!Number.isNaN(dateMs)) {
		const deltaSeconds = Math.ceil((dateMs - Date.now()) / 1000);
		return deltaSeconds > 0 ? deltaSeconds : 0;
	}
	return undefined;
}

function summarizeErrorBody(rawBody: string): { errorCode?: string; detail?: string } {
	const trimmed = rawBody.trim();
	if (trimmed.length === 0) {
		return {};
	}

	try {
		const parsed: unknown = JSON.parse(trimmed);
		if (isPlainObject(parsed)) {
			const errorCode =
				typeof parsed.code === 'string' && parsed.code.trim().length > 0
					? parsed.code.trim()
					: undefined;

			if (typeof parsed.detail === 'string' && parsed.detail.trim().length > 0) {
				return {
					...(errorCode !== undefined ? { errorCode } : {}),
					detail: parsed.detail.trim(),
				};
			}
			if (typeof parsed.message === 'string' && parsed.message.trim().length > 0) {
				return {
					...(errorCode !== undefined ? { errorCode } : {}),
					detail: parsed.message.trim(),
				};
			}
			if (typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
				return {
					...(errorCode !== undefined ? { errorCode } : {}),
					detail: parsed.error.trim(),
				};
			}

			const fieldMessages: string[] = [];
			for (const [key, value] of Object.entries(parsed)) {
				if (key === 'code') {
					continue;
				}
				if (Array.isArray(value)) {
					fieldMessages.push(`${key}: ${value.map((v) => String(v)).join(', ')}`);
				} else if (typeof value === 'string') {
					fieldMessages.push(`${key}: ${value}`);
				} else if (value !== null && value !== undefined) {
					fieldMessages.push(`${key}: ${JSON.stringify(value)}`);
				}
			}
			if (fieldMessages.length > 0) {
				return {
					...(errorCode !== undefined ? { errorCode } : {}),
					detail: fieldMessages.join('; '),
				};
			}
		}
	} catch {
		// Non-JSON body (e.g. WAF HTML or plain-text proxy error)
	}

	return { detail: trimmed.slice(0, 500) };
}

function classifyHttpStatus(statusCode: number): { kind: RecallErrorKind; defaultMessage: string } {
	switch (statusCode) {
		case 400:
			return { kind: 'bad_request', defaultMessage: 'Recall.ai rejected the request payload (HTTP 400)' };
		case 401:
			return { kind: 'unauthorized', defaultMessage: 'Recall.ai authentication failed: invalid API key (HTTP 401)' };
		case 402:
			return { kind: 'insufficient_balance', defaultMessage: 'Recall.ai workspace has insufficient credit balance (HTTP 402)' };
		case 403:
			return { kind: 'waf_blocked', defaultMessage: 'Recall.ai WAF blocked the request (HTTP 403)' };
		case 404:
			return { kind: 'not_found', defaultMessage: 'Recall.ai resource not found (HTTP 404)' };
		case 405:
			return {
				kind: 'method_not_allowed',
				defaultMessage: 'Method not allowed for this Recall.ai resource state (HTTP 405; e.g. deleting an already-dispatched bot)',
			};
		case 409:
			return { kind: 'conflict', defaultMessage: 'Recall.ai resource conflict — retry with exponential backoff (HTTP 409)' };
		case 429:
			return { kind: 'rate_limited', defaultMessage: 'Recall.ai rate limit exceeded (HTTP 429)' };
		case 502:
		case 503:
		case 504:
			return { kind: 'server_overloaded', defaultMessage: `Recall.ai temporarily unavailable due to high load (HTTP ${statusCode})` };
		case 507:
			return { kind: 'adhoc_pool_exhausted', defaultMessage: 'Recall.ai ad-hoc bot pool exhausted — retry after Retry-After (HTTP 507)' };
		default:
			return { kind: 'http_error', defaultMessage: `Recall.ai API request failed (HTTP ${statusCode})` };
	}
}

export function buildRecallHttpFailure(
	statusCode: number,
	headers: Readonly<Record<string, string>>,
	rawBody: string,
	token: ApiToken,
): RecallFailure {
	const { kind, defaultMessage } = classifyHttpStatus(statusCode);
	const retryAfterSeconds = parseRetryAfterSeconds(headers);
	const extracted = summarizeErrorBody(rawBody);

	const sanitizedCode =
		extracted.errorCode !== undefined ? token.redact(extracted.errorCode) : undefined;
	const sanitizedDetail =
		extracted.detail !== undefined ? token.redact(extracted.detail) : undefined;

	const messageParts = [defaultMessage];
	if (sanitizedCode !== undefined) {
		messageParts.push(`[${sanitizedCode}]`);
	}
	if (sanitizedDetail !== undefined) {
		messageParts.push(sanitizedDetail);
	}
	if (retryAfterSeconds !== undefined) {
		messageParts.push(`(Retry-After: ${retryAfterSeconds}s)`);
	}

	return {
		kind,
		statusCode,
		message: token.redact(messageParts.join(' — ')),
		...(sanitizedCode !== undefined ? { errorCode: sanitizedCode } : {}),
		...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
		...(sanitizedDetail !== undefined ? { detail: sanitizedDetail } : {}),
	};
}

export function buildNetworkFailure(cause: unknown, token: ApiToken): RecallFailure {
	const rawMessage = cause instanceof Error ? cause.message : String(cause);
	return {
		kind: 'network_error',
		message: token.redact(`Recall.ai network request failed: ${rawMessage}`),
	};
}

export function buildInvalidResponseFailure(
	statusCode: number,
	detail: string,
	token: ApiToken,
): RecallFailure {
	return {
		kind: 'invalid_response',
		statusCode,
		message: token.redact(`Recall.ai returned invalid JSON (HTTP ${statusCode}): ${detail}`),
	};
}
