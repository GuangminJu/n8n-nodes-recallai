import { DeduplicationKey, ResourceId } from '../domain/Identifiers';
import {
	assertNever,
	ok,
	parseOptionalJsonObject,
	type JsonObject,
	type ParseError,
	type Result,
} from '../domain/Result';
import type { HttpRequestSpec } from './HttpRequestSpec';

export interface ScheduleCalendarEventBotCommand {
	readonly kind: 'calendarEventBot.schedule';
	readonly calendarEventId: ResourceId;
	readonly deduplicationKey: DeduplicationKey;
	readonly botConfig: JsonObject;
}

export interface UnscheduleCalendarEventBotCommand {
	readonly kind: 'calendarEventBot.unschedule';
	readonly calendarEventId: ResourceId;
}

export type CalendarEventBotCommand =
	| ScheduleCalendarEventBotCommand
	| UnscheduleCalendarEventBotCommand;

export interface RawScheduleCalendarEventBotInput {
	readonly calendarEventId: unknown;
	readonly deduplicationKey: unknown;
	readonly botConfig?: unknown;
}

export function parseScheduleCalendarEventBotInput(
	raw: RawScheduleCalendarEventBotInput,
): Result<ScheduleCalendarEventBotCommand, ParseError> {
	const calendarEventId = ResourceId.parse(raw.calendarEventId, 'calendarEventId');
	if (!calendarEventId.ok) {
		return calendarEventId;
	}

	const deduplicationKey = DeduplicationKey.parse(raw.deduplicationKey, 'deduplicationKey');
	if (!deduplicationKey.ok) {
		return deduplicationKey;
	}

	const parsedConfig = parseOptionalJsonObject(raw.botConfig, 'botConfig');
	if (!parsedConfig.ok) {
		return parsedConfig;
	}

	return ok({
		kind: 'calendarEventBot.schedule',
		calendarEventId: calendarEventId.value,
		deduplicationKey: deduplicationKey.value,
		botConfig: parsedConfig.value ?? {},
	});
}

export function parseUnscheduleCalendarEventBotInput(
	rawCalendarEventId: unknown,
): Result<UnscheduleCalendarEventBotCommand, ParseError> {
	const calendarEventId = ResourceId.parse(rawCalendarEventId, 'calendarEventId');
	if (!calendarEventId.ok) {
		return calendarEventId;
	}
	return ok({
		kind: 'calendarEventBot.unschedule',
		calendarEventId: calendarEventId.value,
	});
}

export function buildCalendarEventBotRequest(command: CalendarEventBotCommand): HttpRequestSpec {
	switch (command.kind) {
		case 'calendarEventBot.schedule':
			return {
				method: 'POST',
				path: `/api/v2/calendar-events/${command.calendarEventId.toString()}/bot/`,
				body: {
					deduplication_key: command.deduplicationKey.toString(),
					bot_config: command.botConfig,
				},
			};
		case 'calendarEventBot.unschedule':
			return {
				method: 'DELETE',
				path: `/api/v2/calendar-events/${command.calendarEventId.toString()}/bot/`,
			};
		default:
			return assertNever(command, 'CalendarEventBotCommand');
	}
}
