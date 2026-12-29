import { ResourceId } from '../domain/Identifiers';
import {
	assertNever,
	ok,
	parseOptionalJsonObject,
	type JsonObject,
	type ParseError,
	type Result,
} from '../domain/Result';
import type { HttpRequestSpec } from './HttpRequestSpec';

export interface StartRecordingCommand {
	readonly kind: 'recording.start';
	readonly botId: ResourceId;
	readonly recordingConfig?: JsonObject;
}

export interface StopRecordingCommand {
	readonly kind: 'recording.stop';
	readonly botId: ResourceId;
}

export interface PauseRecordingCommand {
	readonly kind: 'recording.pause';
	readonly botId: ResourceId;
}

export interface ResumeRecordingCommand {
	readonly kind: 'recording.resume';
	readonly botId: ResourceId;
}

export type RecordingCommand =
	| StartRecordingCommand
	| StopRecordingCommand
	| PauseRecordingCommand
	| ResumeRecordingCommand;

export function parseStartRecordingInput(
	rawBotId: unknown,
	rawRecordingConfig?: unknown,
): Result<StartRecordingCommand, ParseError> {
	const botId = ResourceId.parse(rawBotId, 'botId');
	if (!botId.ok) {
		return botId;
	}

	const recordingConfig = parseOptionalJsonObject(rawRecordingConfig, 'recordingConfig');
	if (!recordingConfig.ok) {
		return recordingConfig;
	}

	return ok({
		kind: 'recording.start',
		botId: botId.value,
		...(recordingConfig.value !== undefined ? { recordingConfig: recordingConfig.value } : {}),
	});
}

export function parseStopRecordingInput(
	rawBotId: unknown,
): Result<StopRecordingCommand, ParseError> {
	const botId = ResourceId.parse(rawBotId, 'botId');
	if (!botId.ok) {
		return botId;
	}
	return ok({ kind: 'recording.stop', botId: botId.value });
}

export function parsePauseRecordingInput(
	rawBotId: unknown,
): Result<PauseRecordingCommand, ParseError> {
	const botId = ResourceId.parse(rawBotId, 'botId');
	if (!botId.ok) {
		return botId;
	}
	return ok({ kind: 'recording.pause', botId: botId.value });
}

export function parseResumeRecordingInput(
	rawBotId: unknown,
): Result<ResumeRecordingCommand, ParseError> {
	const botId = ResourceId.parse(rawBotId, 'botId');
	if (!botId.ok) {
		return botId;
	}
	return ok({ kind: 'recording.resume', botId: botId.value });
}

export function buildRecordingRequest(command: RecordingCommand): HttpRequestSpec {
	switch (command.kind) {
		case 'recording.start':
			return {
				method: 'POST',
				path: `/api/v1/bot/${command.botId.toString()}/start_recording/`,
				...(command.recordingConfig !== undefined ? { body: command.recordingConfig } : {}),
			};
		case 'recording.stop':
			return {
				method: 'POST',
				path: `/api/v1/bot/${command.botId.toString()}/stop_recording/`,
			};
		case 'recording.pause':
			return {
				method: 'POST',
				path: `/api/v1/bot/${command.botId.toString()}/pause_recording/`,
			};
		case 'recording.resume':
			return {
				method: 'POST',
				path: `/api/v1/bot/${command.botId.toString()}/resume_recording/`,
			};
		default:
			return assertNever(command, 'RecordingCommand');
	}
}
