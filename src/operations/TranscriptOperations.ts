import { ResourceId } from '../domain/Identifiers';
import {
	assertNever,
	err,
	ok,
	parseError,
	parseJsonObject,
	parseOptionalJsonObject,
	parseStringRecord,
	type JsonObject,
	type ParseError,
	type Result,
} from '../domain/Result';
import type { HttpRequestSpec } from './HttpRequestSpec';

export interface CreateTranscriptCommand {
	readonly kind: 'transcript.create';
	readonly recordingId: ResourceId;
	readonly provider: JsonObject;
	readonly diarization?: JsonObject;
	readonly metadata?: Readonly<Record<string, string>>;
}

export interface GetTranscriptCommand {
	readonly kind: 'transcript.get';
	readonly transcriptId: ResourceId;
}

export type TranscriptCommand = CreateTranscriptCommand | GetTranscriptCommand;

export interface RawCreateTranscriptInput {
	readonly recordingId: unknown;
	readonly provider: unknown;
	readonly diarization?: unknown;
	readonly metadata?: unknown;
}

export function parseCreateTranscriptInput(
	raw: RawCreateTranscriptInput,
): Result<CreateTranscriptCommand, ParseError> {
	const recordingId = ResourceId.parse(raw.recordingId, 'recordingId');
	if (!recordingId.ok) {
		return recordingId;
	}

	const provider = parseJsonObject(raw.provider, 'provider');
	if (!provider.ok) {
		return provider;
	}

	if (Object.keys(provider.value).length === 0) {
		return err(
			parseError(
				'invalid_object',
				'provider',
				'provider must specify a transcription provider (e.g. {"recallai_async": {}})',
			),
		);
	}

	const diarization = parseOptionalJsonObject(raw.diarization, 'diarization');
	if (!diarization.ok) {
		return diarization;
	}

	let metadata: Readonly<Record<string, string>> | undefined;
	if (
		raw.metadata !== undefined &&
		raw.metadata !== null &&
		!(typeof raw.metadata === 'string' && raw.metadata.trim().length === 0)
	) {
		const parsed = parseStringRecord(raw.metadata, 'metadata');
		if (!parsed.ok) {
			return parsed;
		}
		metadata = parsed.value;
	}

	return ok({
		kind: 'transcript.create',
		recordingId: recordingId.value,
		provider: provider.value,
		...(diarization.value !== undefined ? { diarization: diarization.value } : {}),
		...(metadata !== undefined ? { metadata } : {}),
	});
}

export function parseGetTranscriptInput(
	rawTranscriptId: unknown,
): Result<GetTranscriptCommand, ParseError> {
	const transcriptId = ResourceId.parse(rawTranscriptId, 'transcriptId');
	if (!transcriptId.ok) {
		return transcriptId;
	}
	return ok({ kind: 'transcript.get', transcriptId: transcriptId.value });
}

export function buildTranscriptRequest(command: TranscriptCommand): HttpRequestSpec {
	switch (command.kind) {
		case 'transcript.create': {
			const body: Record<string, JsonObject[string]> = {
				provider: command.provider,
			};
			if (command.diarization !== undefined) {
				body.diarization = command.diarization;
			}
			if (command.metadata !== undefined) {
				body.metadata = command.metadata;
			}
			return {
				method: 'POST',
				path: `/api/v1/recording/${command.recordingId.toString()}/create_transcript/`,
				body,
			};
		}
		case 'transcript.get':
			return {
				method: 'GET',
				path: `/api/v1/transcript/${command.transcriptId.toString()}/`,
			};
		default:
			return assertNever(command, 'TranscriptCommand');
	}
}
