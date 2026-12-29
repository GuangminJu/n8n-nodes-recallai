import { assertNever } from '../domain/Result';
import { buildBotRequest, type BotCommand } from './BotOperations';
import {
	buildCalendarEventBotRequest,
	type CalendarEventBotCommand,
} from './CalendarEventBotOperations';
import type { HttpRequestSpec } from './HttpRequestSpec';
import { buildRecordingRequest, type RecordingCommand } from './RecordingOperations';
import { buildTranscriptRequest, type TranscriptCommand } from './TranscriptOperations';

export type RecallCommand =
	| BotCommand
	| RecordingCommand
	| TranscriptCommand
	| CalendarEventBotCommand;

export function buildHttpRequest(command: RecallCommand): HttpRequestSpec {
	switch (command.kind) {
		case 'bot.create':
		case 'bot.get':
		case 'bot.list':
		case 'bot.remove':
			return buildBotRequest(command);
		case 'recording.start':
		case 'recording.stop':
		case 'recording.pause':
		case 'recording.resume':
			return buildRecordingRequest(command);
		case 'transcript.create':
		case 'transcript.get':
			return buildTranscriptRequest(command);
		case 'calendarEventBot.schedule':
		case 'calendarEventBot.unschedule':
			return buildCalendarEventBotRequest(command);
		default:
			return assertNever(command, 'RecallCommand');
	}
}
