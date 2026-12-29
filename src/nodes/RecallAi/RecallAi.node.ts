import {
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type NodeConnectionType,
} from 'n8n-workflow';
import { ClientConfig } from '../../domain/ClientConfig';
import { err, isPlainObject, parseError, type JsonObject, type ParseError, type Result } from '../../domain/Result';
import {
	parseCreateBotInput,
	parseGetBotInput,
	parseListBotsInput,
	parseRemoveBotInput,
} from '../../operations/BotOperations';
import {
	parseScheduleCalendarEventBotInput,
	parseUnscheduleCalendarEventBotInput,
} from '../../operations/CalendarEventBotOperations';
import type { RecallCommand } from '../../operations/OperationRouter';
import {
	parsePauseRecordingInput,
	parseResumeRecordingInput,
	parseStartRecordingInput,
	parseStopRecordingInput,
} from '../../operations/RecordingOperations';
import {
	parseCreateTranscriptInput,
	parseGetTranscriptInput,
} from '../../operations/TranscriptOperations';
import { RecallClient } from '../../transport/RecallClient';
import { recallAiProperties } from './RecallAi.properties';

const MAIN_CONNECTION: NodeConnectionType = 'main';

function parseItemCommand(
	context: IExecuteFunctions,
	itemIndex: number,
): Result<RecallCommand, ParseError> {
	const resource = context.getNodeParameter('resource', itemIndex) as string;
	const operation = context.getNodeParameter('operation', itemIndex) as string;

	if (resource === 'bot') {
		switch (operation) {
			case 'create':
				return parseCreateBotInput({
					meetingUrl: context.getNodeParameter('meetingUrl', itemIndex),
					botName: context.getNodeParameter('botName', itemIndex, ''),
					joinAt: context.getNodeParameter('joinAt', itemIndex, ''),
					recordingConfig: context.getNodeParameter('recordingConfigJson', itemIndex, ''),
					metadata: context.getNodeParameter('metadataJson', itemIndex, ''),
					additionalBody: context.getNodeParameter('additionalBodyJson', itemIndex, ''),
				});
			case 'get':
				return parseGetBotInput(context.getNodeParameter('botId', itemIndex));
			case 'list': {
				const filters = context.getNodeParameter(
					'botListFilters',
					itemIndex,
					{},
				) as Record<string, unknown>;
				return parseListBotsInput({
					meetingUrl: filters.meetingUrl,
					status: filters.status,
					platform: filters.platform,
					joinAtAfter: filters.joinAtAfter,
					joinAtBefore: filters.joinAtBefore,
					page: filters.page,
					useCursor: filters.useCursor,
					metadataFilters: filters.metadataFiltersJson,
				});
			}
			case 'remove':
				return parseRemoveBotInput(
					context.getNodeParameter('botId', itemIndex),
					context.getNodeParameter('removeMode', itemIndex, 'leaveCall'),
				);
			default:
				return err(
					parseError(
						'unsupported_operation',
						'operation',
						`Unsupported bot operation: ${operation}`,
					),
				);
		}
	}

	if (resource === 'recording') {
		const botId = context.getNodeParameter('recordingBotId', itemIndex);
		switch (operation) {
			case 'start':
				return parseStartRecordingInput(
					botId,
					context.getNodeParameter('startRecordingConfigJson', itemIndex, ''),
				);
			case 'stop':
				return parseStopRecordingInput(botId);
			case 'pause':
				return parsePauseRecordingInput(botId);
			case 'resume':
				return parseResumeRecordingInput(botId);
			default:
				return err(
					parseError(
						'unsupported_operation',
						'operation',
						`Unsupported recording operation: ${operation}`,
					),
				);
		}
	}

	if (resource === 'transcript') {
		switch (operation) {
			case 'create': {
				const preset = context.getNodeParameter(
					'providerPreset',
					itemIndex,
					'recallai_async',
				) as string;
				let provider: unknown;
				if (preset === 'recallai_async') {
					const languageCode = String(
						context.getNodeParameter('languageCode', itemIndex, ''),
					).trim();
					const asyncSettings: JsonObject =
						languageCode.length > 0 ? { language_code: languageCode } : {};
					provider = { recallai_async: asyncSettings };
				} else {
					provider = context.getNodeParameter('providerJson', itemIndex);
				}

				return parseCreateTranscriptInput({
					recordingId: context.getNodeParameter('recordingId', itemIndex),
					provider,
					diarization: context.getNodeParameter('diarizationJson', itemIndex, ''),
					metadata: context.getNodeParameter('transcriptMetadataJson', itemIndex, ''),
				});
			}
			case 'get':
				return parseGetTranscriptInput(context.getNodeParameter('transcriptId', itemIndex));
			default:
				return err(
					parseError(
						'unsupported_operation',
						'operation',
						`Unsupported transcript operation: ${operation}`,
					),
				);
		}
	}

	if (resource === 'calendarEventBot') {
		const calendarEventId = context.getNodeParameter('calendarEventId', itemIndex);
		switch (operation) {
			case 'schedule':
				return parseScheduleCalendarEventBotInput({
					calendarEventId,
					deduplicationKey: context.getNodeParameter('deduplicationKey', itemIndex),
					botConfig: context.getNodeParameter('botConfigJson', itemIndex, '{}'),
				});
			case 'unschedule':
				return parseUnscheduleCalendarEventBotInput(calendarEventId);
			default:
				return err(
					parseError(
						'unsupported_operation',
						'operation',
						`Unsupported calendarEventBot operation: ${operation}`,
					),
				);
		}
	}

	return err(
		parseError('unsupported_operation', 'resource', `Unsupported resource: ${resource}`),
	);
}

function toExecutionJson(
	command: RecallCommand,
	status: number,
	data: unknown,
): IDataObject {
	if (isPlainObject(data)) {
		return data as IDataObject;
	}
	if (data === null && command.kind === 'bot.remove' && command.mode === 'deleteScheduled') {
		return {
			deleted: true,
			bot_id: command.botId.toString(),
			status_code: status,
		};
	}
	if (data === null) {
		return {
			ok: true,
			status_code: status,
		};
	}
	return {
		status_code: status,
		data: data as IDataObject[string],
	};
}

export class RecallAi implements INodeType {
	public readonly description: INodeTypeDescription = {
		displayName: 'Recall.ai',
		name: 'recallAi',
		icon: 'file:recallai.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Manage Recall.ai meeting bots, live recording controls, asynchronous transcripts, and Calendar V2 event bots',
		defaults: {
			name: 'Recall.ai',
		},
		inputs: [MAIN_CONNECTION],
		outputs: [MAIN_CONNECTION],
		usableAsTool: true,
		credentials: [
			{
				name: 'recallAiApi',
				required: true,
			},
		],
		properties: recallAiProperties,
	};

	public async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const credentials = await this.getCredentials('recallAiApi');
		const configResult = ClientConfig.parse({
			apiKey: credentials.apiKey,
			region: credentials.region,
			customBaseUrl: credentials.customBaseUrl,
		});

		if (!configResult.ok) {
			throw new NodeOperationError(
				this.getNode(),
				`Invalid Recall.ai credentials (${configResult.error.field}): ${configResult.error.message}`,
			);
		}

		const client = new RecallClient(configResult.value);
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			const commandResult = parseItemCommand(this, itemIndex);
			if (!commandResult.ok) {
				const message = `Invalid parameter "${commandResult.error.field}": ${commandResult.error.message}`;
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: message,
							kind: commandResult.error.kind,
							field: commandResult.error.field,
						},
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				throw new NodeOperationError(this.getNode(), message, { itemIndex });
			}

			const responseResult = await client.execute(commandResult.value);
			if (!responseResult.ok) {
				const failure = responseResult.error;
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: failure.message,
							kind: failure.kind,
							...(failure.statusCode !== undefined
								? { statusCode: failure.statusCode }
								: {}),
							...(failure.errorCode !== undefined
								? { errorCode: failure.errorCode }
								: {}),
							...(failure.retryAfterSeconds !== undefined
								? { retryAfterSeconds: failure.retryAfterSeconds }
								: {}),
						},
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				throw new NodeOperationError(this.getNode(), failure.message, {
					itemIndex,
					...(failure.detail !== undefined ? { description: failure.detail } : {}),
				});
			}

			returnData.push({
				json: toExecutionJson(
					commandResult.value,
					responseResult.value.status,
					responseResult.value.data,
				),
				pairedItem: { item: itemIndex },
			});
		}

		return [returnData];
	}
}
