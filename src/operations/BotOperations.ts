import { IsoTimestamp, MeetingUrl, PageNumber, ResourceId } from '../domain/Identifiers';
import {
	assertNever,
	err,
	ok,
	parseError,
	parseOptionalJsonObject,
	parseStringRecord,
	type JsonObject,
	type ParseError,
	type Result,
} from '../domain/Result';
import type { HttpRequestSpec } from './HttpRequestSpec';

export type RemoveBotMode = 'leaveCall' | 'deleteScheduled';

export interface CreateBotCommand {
	readonly kind: 'bot.create';
	readonly meetingUrl: MeetingUrl;
	readonly botName?: string;
	readonly joinAt?: IsoTimestamp;
	readonly recordingConfig?: JsonObject;
	readonly metadata?: Readonly<Record<string, string>>;
	readonly additionalBody?: JsonObject;
}

export interface GetBotCommand {
	readonly kind: 'bot.get';
	readonly botId: ResourceId;
}

export interface ListBotsCommand {
	readonly kind: 'bot.list';
	readonly meetingUrl?: string;
	readonly status?: readonly string[];
	readonly platform?: readonly string[];
	readonly joinAtAfter?: IsoTimestamp;
	readonly joinAtBefore?: IsoTimestamp;
	readonly page?: PageNumber;
	readonly useCursor?: string;
	readonly metadataFilters?: Readonly<Record<string, string>>;
}

export interface RemoveBotCommand {
	readonly kind: 'bot.remove';
	readonly botId: ResourceId;
	readonly mode: RemoveBotMode;
}

export type BotCommand = CreateBotCommand | GetBotCommand | ListBotsCommand | RemoveBotCommand;

export interface RawCreateBotInput {
	readonly meetingUrl: unknown;
	readonly botName?: unknown;
	readonly joinAt?: unknown;
	readonly recordingConfig?: unknown;
	readonly metadata?: unknown;
	readonly additionalBody?: unknown;
}

export interface RawListBotsInput {
	readonly meetingUrl?: unknown;
	readonly status?: unknown;
	readonly platform?: unknown;
	readonly joinAtAfter?: unknown;
	readonly joinAtBefore?: unknown;
	readonly page?: unknown;
	readonly useCursor?: unknown;
	readonly metadataFilters?: unknown;
}

function parseOptionalNonEmptyString(
	raw: unknown,
	field: string,
): Result<string | undefined, ParseError> {
	if (raw === undefined || raw === null) {
		return ok(undefined);
	}
	if (typeof raw !== 'string') {
		return err(parseError('invalid_object', field, `${field} must be a string`));
	}
	const trimmed = raw.trim();
	return ok(trimmed.length > 0 ? trimmed : undefined);
}

function parseOptionalStringList(
	raw: unknown,
	field: string,
): Result<readonly string[] | undefined, ParseError> {
	if (raw === undefined || raw === null) {
		return ok(undefined);
	}
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (trimmed.length === 0) {
			return ok(undefined);
		}
		const parts = trimmed
			.split(',')
			.map((item) => item.trim())
			.filter((item) => item.length > 0);
		return ok(parts.length > 0 ? parts : undefined);
	}
	if (Array.isArray(raw)) {
		const items: string[] = [];
		for (const element of raw) {
			if (typeof element !== 'string') {
				return err(parseError('invalid_object', field, `${field} entries must be strings`));
			}
			const trimmed = element.trim();
			if (trimmed.length > 0) {
				items.push(trimmed);
			}
		}
		return ok(items.length > 0 ? items : undefined);
	}
	return err(
		parseError(
			'invalid_object',
			field,
			`${field} must be a string array or comma-separated string`,
		),
	);
}

export function parseCreateBotInput(raw: RawCreateBotInput): Result<CreateBotCommand, ParseError> {
	const meetingUrl = MeetingUrl.parse(raw.meetingUrl, 'meetingUrl');
	if (!meetingUrl.ok) {
		return meetingUrl;
	}

	const botName = parseOptionalNonEmptyString(raw.botName, 'botName');
	if (!botName.ok) {
		return botName;
	}

	let joinAt: IsoTimestamp | undefined;
	if (raw.joinAt !== undefined && raw.joinAt !== null && String(raw.joinAt).trim().length > 0) {
		const parsedJoinAt = IsoTimestamp.parse(raw.joinAt, 'joinAt');
		if (!parsedJoinAt.ok) {
			return parsedJoinAt;
		}
		joinAt = parsedJoinAt.value;
	}

	const recordingConfig = parseOptionalJsonObject(raw.recordingConfig, 'recordingConfig');
	if (!recordingConfig.ok) {
		return recordingConfig;
	}

	let metadata: Readonly<Record<string, string>> | undefined;
	if (
		raw.metadata !== undefined &&
		raw.metadata !== null &&
		!(typeof raw.metadata === 'string' && raw.metadata.trim().length === 0)
	) {
		const parsedMetadata = parseStringRecord(raw.metadata, 'metadata');
		if (!parsedMetadata.ok) {
			return parsedMetadata;
		}
		metadata = parsedMetadata.value;
	}

	const additionalBody = parseOptionalJsonObject(raw.additionalBody, 'additionalBody');
	if (!additionalBody.ok) {
		return additionalBody;
	}

	return ok({
		kind: 'bot.create',
		meetingUrl: meetingUrl.value,
		...(botName.value !== undefined ? { botName: botName.value } : {}),
		...(joinAt !== undefined ? { joinAt } : {}),
		...(recordingConfig.value !== undefined ? { recordingConfig: recordingConfig.value } : {}),
		...(metadata !== undefined ? { metadata } : {}),
		...(additionalBody.value !== undefined ? { additionalBody: additionalBody.value } : {}),
	});
}

export function parseGetBotInput(rawBotId: unknown): Result<GetBotCommand, ParseError> {
	const botId = ResourceId.parse(rawBotId, 'botId');
	if (!botId.ok) {
		return botId;
	}
	return ok({ kind: 'bot.get', botId: botId.value });
}

export function parseListBotsInput(raw: RawListBotsInput): Result<ListBotsCommand, ParseError> {
	const meetingUrl = parseOptionalNonEmptyString(raw.meetingUrl, 'meetingUrl');
	if (!meetingUrl.ok) {
		return meetingUrl;
	}

	const status = parseOptionalStringList(raw.status, 'status');
	if (!status.ok) {
		return status;
	}

	const platform = parseOptionalStringList(raw.platform, 'platform');
	if (!platform.ok) {
		return platform;
	}

	let joinAtAfter: IsoTimestamp | undefined;
	if (
		raw.joinAtAfter !== undefined &&
		raw.joinAtAfter !== null &&
		String(raw.joinAtAfter).trim().length > 0
	) {
		const parsed = IsoTimestamp.parse(raw.joinAtAfter, 'joinAtAfter');
		if (!parsed.ok) {
			return parsed;
		}
		joinAtAfter = parsed.value;
	}

	let joinAtBefore: IsoTimestamp | undefined;
	if (
		raw.joinAtBefore !== undefined &&
		raw.joinAtBefore !== null &&
		String(raw.joinAtBefore).trim().length > 0
	) {
		const parsed = IsoTimestamp.parse(raw.joinAtBefore, 'joinAtBefore');
		if (!parsed.ok) {
			return parsed;
		}
		joinAtBefore = parsed.value;
	}

	let page: PageNumber | undefined;
	if (raw.page !== undefined && raw.page !== null && String(raw.page).trim().length > 0) {
		const parsed = PageNumber.parse(raw.page, 'page');
		if (!parsed.ok) {
			return parsed;
		}
		page = parsed.value;
	}

	const useCursor = parseOptionalNonEmptyString(raw.useCursor, 'useCursor');
	if (!useCursor.ok) {
		return useCursor;
	}

	let metadataFilters: Readonly<Record<string, string>> | undefined;
	if (
		raw.metadataFilters !== undefined &&
		raw.metadataFilters !== null &&
		!(typeof raw.metadataFilters === 'string' && raw.metadataFilters.trim().length === 0)
	) {
		const parsed = parseStringRecord(raw.metadataFilters, 'metadataFilters');
		if (!parsed.ok) {
			return parsed;
		}
		metadataFilters = parsed.value;
	}

	return ok({
		kind: 'bot.list',
		...(meetingUrl.value !== undefined ? { meetingUrl: meetingUrl.value } : {}),
		...(status.value !== undefined ? { status: status.value } : {}),
		...(platform.value !== undefined ? { platform: platform.value } : {}),
		...(joinAtAfter !== undefined ? { joinAtAfter } : {}),
		...(joinAtBefore !== undefined ? { joinAtBefore } : {}),
		...(page !== undefined ? { page } : {}),
		...(useCursor.value !== undefined ? { useCursor: useCursor.value } : {}),
		...(metadataFilters !== undefined ? { metadataFilters } : {}),
	});
}

export function parseRemoveBotInput(
	rawBotId: unknown,
	rawMode: unknown = 'leaveCall',
): Result<RemoveBotCommand, ParseError> {
	const botId = ResourceId.parse(rawBotId, 'botId');
	if (!botId.ok) {
		return botId;
	}

	if (rawMode !== 'leaveCall' && rawMode !== 'deleteScheduled') {
		return err(
			parseError(
				'invalid_enum',
				'removeMode',
				'removeMode must be "leaveCall" or "deleteScheduled"',
			),
		);
	}

	return ok({
		kind: 'bot.remove',
		botId: botId.value,
		mode: rawMode,
	});
}

export function buildBotRequest(command: BotCommand): HttpRequestSpec {
	switch (command.kind) {
		case 'bot.create': {
			const body: Record<string, JsonObject[string]> = {
				...(command.additionalBody ?? {}),
				meeting_url: command.meetingUrl.toString(),
			};
			if (command.botName !== undefined) {
				body.bot_name = command.botName;
			}
			if (command.joinAt !== undefined) {
				body.join_at = command.joinAt.toString();
			}
			if (command.recordingConfig !== undefined) {
				body.recording_config = command.recordingConfig;
			}
			if (command.metadata !== undefined) {
				body.metadata = command.metadata;
			}
			return {
				method: 'POST',
				path: '/api/v1/bot/',
				body,
			};
		}

		case 'bot.get':
			return {
				method: 'GET',
				path: `/api/v1/bot/${command.botId.toString()}/`,
			};

		case 'bot.list': {
			const query: Array<readonly [string, string]> = [];
			if (command.meetingUrl !== undefined) {
				query.push(['meeting_url', command.meetingUrl]);
			}
			if (command.status !== undefined) {
				for (const entry of command.status) {
					query.push(['status', entry]);
				}
			}
			if (command.platform !== undefined) {
				for (const entry of command.platform) {
					query.push(['platform', entry]);
				}
			}
			if (command.joinAtAfter !== undefined) {
				query.push(['join_at_after', command.joinAtAfter.toString()]);
			}
			if (command.joinAtBefore !== undefined) {
				query.push(['join_at_before', command.joinAtBefore.toString()]);
			}
			if (command.page !== undefined) {
				query.push(['page', command.page.toString()]);
			}
			if (command.useCursor !== undefined) {
				query.push(['use_cursor', command.useCursor]);
			}
			if (command.metadataFilters !== undefined) {
				for (const [key, value] of Object.entries(command.metadataFilters)) {
					query.push([`metadata__${key}`, value]);
				}
			}
			return {
				method: 'GET',
				path: '/api/v1/bot/',
				...(query.length > 0 ? { query } : {}),
			};
		}

		case 'bot.remove':
			switch (command.mode) {
				case 'leaveCall':
					return {
						method: 'POST',
						path: `/api/v1/bot/${command.botId.toString()}/leave_call/`,
					};
				case 'deleteScheduled':
					return {
						method: 'DELETE',
						path: `/api/v1/bot/${command.botId.toString()}/`,
					};
				default:
					return assertNever(command.mode, 'RemoveBotMode');
			}

		default:
			return assertNever(command, 'BotCommand');
	}
}
