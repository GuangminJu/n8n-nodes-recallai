export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;
export interface JsonObject {
	readonly [key: string]: JsonValue;
}
export type JsonArray = readonly JsonValue[];

export type ParseErrorKind =
	| 'missing'
	| 'invalid_token'
	| 'invalid_region'
	| 'invalid_url'
	| 'invalid_id'
	| 'invalid_json'
	| 'invalid_object'
	| 'invalid_timestamp'
	| 'invalid_number'
	| 'invalid_length'
	| 'invalid_enum'
	| 'unsupported_operation';

export interface ParseError {
	readonly kind: ParseErrorKind;
	readonly field: string;
	readonly message: string;
}

export type Result<T, E> =
	| { readonly ok: true; readonly value: T }
	| { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
	return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
	return { ok: false, error };
}

export function parseError(kind: ParseErrorKind, field: string, message: string): ParseError {
	return { kind, field, message };
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return false;
	}
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

function isJsonValue(value: unknown): value is JsonValue {
	if (
		value === null ||
		typeof value === 'string' ||
		typeof value === 'boolean' ||
		(typeof value === 'number' && Number.isFinite(value))
	) {
		return true;
	}
	if (Array.isArray(value)) {
		return value.every(isJsonValue);
	}
	if (isPlainObject(value)) {
		return Object.values(value).every(isJsonValue);
	}
	return false;
}

export function parseJsonObject(raw: unknown, field: string): Result<JsonObject, ParseError> {
	let parsed: unknown = raw;
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (trimmed.length === 0) {
			return err(parseError('missing', field, `${field} is required and must be a JSON object`));
		}
		try {
			parsed = JSON.parse(trimmed);
		} catch (cause) {
			const detail = cause instanceof Error ? cause.message : 'invalid JSON syntax';
			return err(parseError('invalid_json', field, `${field} must be valid JSON: ${detail}`));
		}
	}

	if (!isPlainObject(parsed) || !isJsonValue(parsed)) {
		return err(parseError('invalid_object', field, `${field} must be a plain JSON object`));
	}

	return ok(parsed as JsonObject);
}

export function parseOptionalJsonObject(
	raw: unknown,
	field: string,
): Result<JsonObject | undefined, ParseError> {
	if (raw === undefined || raw === null) {
		return ok(undefined);
	}
	if (typeof raw === 'string' && raw.trim().length === 0) {
		return ok(undefined);
	}
	return parseJsonObject(raw, field);
}

export function parseStringRecord(
	raw: unknown,
	field: string,
): Result<Readonly<Record<string, string>>, ParseError> {
	const objResult = parseJsonObject(raw, field);
	if (!objResult.ok) {
		return objResult;
	}

	const entries: Record<string, string> = {};
	for (const [key, value] of Object.entries(objResult.value)) {
		if (key.trim().length === 0) {
			return err(parseError('invalid_object', field, `${field} contains an empty key`));
		}
		if (typeof value !== 'string') {
			return err(
				parseError('invalid_object', field, `${field}.${key} must be a string value`),
			);
		}
		entries[key] = value;
	}

	return ok(entries);
}

export function assertNever(value: never, context: string): never {
	throw new Error(`Unhandled case in ${context}: ${String(value)}`);
}
