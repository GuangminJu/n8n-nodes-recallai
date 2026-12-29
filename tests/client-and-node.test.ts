import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import type { IExecuteFunctions, INode, INodeExecutionData } from 'n8n-workflow';
import { RecallAiApi } from '../src/credentials/RecallAiApi.credentials';
import { ClientConfig } from '../src/domain/ClientConfig';
import type { Result } from '../src/domain/Result';
import { RecallAi } from '../src/nodes/RecallAi/RecallAi.node';
import {
	parseCreateBotInput,
	parseGetBotInput,
	parseListBotsInput,
	parseRemoveBotInput,
} from '../src/operations/BotOperations';
import {
	parseScheduleCalendarEventBotInput,
	parseUnscheduleCalendarEventBotInput,
} from '../src/operations/CalendarEventBotOperations';
import {
	parsePauseRecordingInput,
	parseResumeRecordingInput,
	parseStartRecordingInput,
	parseStopRecordingInput,
} from '../src/operations/RecordingOperations';
import {
	parseCreateTranscriptInput,
	parseGetTranscriptInput,
} from '../src/operations/TranscriptOperations';
import { RecallClient } from '../src/transport/RecallClient';
import { MockRecallServer } from './mockRecallServer';

const TEST_SECRET = 'rk_test_top_secret_token_998877';

function unwrap<T, E>(result: Result<T, E>): T {
	if (!result.ok) {
		assert.fail(`Expected ok Result, got error: ${JSON.stringify(result.error)}`);
	}
	return result.value;
}

interface HarnessOptions {
	readonly credentials: Record<string, unknown>;
	readonly items: ReadonlyArray<Record<string, unknown>>;
	readonly continueOnFail?: boolean;
}

function createExecuteHarness(options: HarnessOptions): IExecuteFunctions {
	const fakeNode: INode = {
		id: 'node-recall-test',
		name: 'Recall.ai',
		type: 'n8n-nodes-recallai.recallAi',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};

	const inputData: INodeExecutionData[] = options.items.map(() => ({ json: {} }));

	const harness = {
		getCredentials: async (name: string) => {
			assert.equal(name, 'recallAiApi');
			return options.credentials;
		},
		getInputData: () => inputData,
		getNode: () => fakeNode,
		continueOnFail: () => Boolean(options.continueOnFail),
		getNodeParameter: (name: string, itemIndex: number, fallback?: unknown) => {
			const itemParams = options.items[itemIndex];
			if (itemParams !== undefined && name in itemParams) {
				return itemParams[name];
			}
			return fallback;
		},
	};

	return harness as unknown as IExecuteFunctions;
}

describe('RecallClient and RecallAi n8n node against local mock Recall.ai HTTP server', () => {
	const server = new MockRecallServer(TEST_SECRET);

	before(async () => {
		await server.start();
	});

	after(async () => {
		await server.stop();
	});

	beforeEach(() => {
		server.clearRequests();
		server.setNextForcedResponse(undefined);
	});

	function createClient(apiKey = TEST_SECRET): RecallClient {
		const config = unwrap(
			ClientConfig.parse({
				apiKey,
				region: 'custom',
				customBaseUrl: server.baseUrl,
				timeoutMs: 5000,
			}),
		);
		return new RecallClient(config);
	}

	it('covers all Bot Lifecycle, Recording Controls, Transcripts, and Calendar Event Bot endpoints', async () => {
		const client = createClient();

		// 1. Bot create
		const createCmd = unwrap(
			parseCreateBotInput({
				meetingUrl: 'https://meet.google.com/abc-defg-hij',
				botName: 'Mellos Bot',
				joinAt: '2026-12-30T15:00:00Z',
				recordingConfig: '{"transcript":{"provider":{"recallai_streaming":{}}}}',
				metadata: '{"team":"engineering"}',
			}),
		);
		const createRes = unwrap(await client.execute(createCmd));
		assert.equal(createRes.status, 201);

		// 2. Bot get
		const getCmd = unwrap(parseGetBotInput('bot-1111-2222-3333-444444444444'));
		unwrap(await client.execute(getCmd));

		// 3. Bot list
		const listCmd = unwrap(
			parseListBotsInput({
				status: ['in_call_recording'],
				platform: ['google_meet'],
				page: 1,
				metadataFilters: { team: 'engineering' },
			}),
		);
		unwrap(await client.execute(listCmd));

		// 4a. Bot remove (leaveCall)
		const leaveCmd = unwrap(
			parseRemoveBotInput('bot-1111-2222-3333-444444444444', 'leaveCall'),
		);
		unwrap(await client.execute(leaveCmd));

		// 4b. Bot remove (deleteScheduled -> HTTP 204)
		const deleteCmd = unwrap(parseRemoveBotInput('bot-scheduled-99', 'deleteScheduled'));
		const deleteRes = unwrap(await client.execute(deleteCmd));
		assert.equal(deleteRes.status, 204);
		assert.equal(deleteRes.data, null);

		// 5-8. Recording start, pause, resume, stop
		const recordingCmds = [
			unwrap(parseStartRecordingInput('bot-1', { video_mixed_mp4: {} })),
			unwrap(parsePauseRecordingInput('bot-1')),
			unwrap(parseResumeRecordingInput('bot-1')),
			unwrap(parseStopRecordingInput('bot-1')),
		];
		for (const cmd of recordingCmds) {
			unwrap(await client.execute(cmd));
		}

		// 9-10. Transcript create & get
		const trCreate = unwrap(
			parseCreateTranscriptInput({
				recordingId: 'rec-aaaa-bbbb',
				provider: { recallai_async: { language_code: 'en' } },
				diarization: { use_separate_streams_when_available: true },
				metadata: { workflow: 'summary' },
			}),
		);
		const trGet = unwrap(parseGetTranscriptInput('tr-9999-8888-7777'));
		unwrap(await client.execute(trCreate));
		unwrap(await client.execute(trGet));

		// 11-12. Calendar Event Bot schedule & unschedule (Calendar V2)
		const calSched = unwrap(
			parseScheduleCalendarEventBotInput({
				calendarEventId: 'cal-evt-01',
				deduplicationKey: '2026-12-30T15:00:00Z-meet',
				botConfig: { bot_name: 'Calendar Bot' },
			}),
		);
		const calUnsched = unwrap(parseUnscheduleCalendarEventBotInput('cal-evt-01'));
		unwrap(await client.execute(calSched));
		unwrap(await client.execute(calUnsched));

		// Verify exact HTTP methods, paths, and Authorization: Token headers sent on wire
		assert.equal(server.requests.length, 13);
		for (const recorded of server.requests) {
			assert.equal(recorded.headers.authorization, `Token ${TEST_SECRET}`);
		}
		assert.deepEqual(
			server.requests.map((r) => `${r.method} ${r.path}`),
			[
				'POST /api/v1/bot/',
				'GET /api/v1/bot/bot-1111-2222-3333-444444444444/',
				'GET /api/v1/bot/',
				'POST /api/v1/bot/bot-1111-2222-3333-444444444444/leave_call/',
				'DELETE /api/v1/bot/bot-scheduled-99/',
				'POST /api/v1/bot/bot-1/start_recording/',
				'POST /api/v1/bot/bot-1/pause_recording/',
				'POST /api/v1/bot/bot-1/resume_recording/',
				'POST /api/v1/bot/bot-1/stop_recording/',
				'POST /api/v1/recording/rec-aaaa-bbbb/create_transcript/',
				'GET /api/v1/transcript/tr-9999-8888-7777/',
				'POST /api/v2/calendar-events/cal-evt-01/bot/',
				'DELETE /api/v2/calendar-events/cal-evt-01/bot/',
			],
		);
	});

	it('classifies Recall.ai error envelopes and always redacts echoed API tokens', async () => {
		const leakedToken = 'rk_secret_echo_check_445566';
		const client = createClient(leakedToken);

		// 401 where server echoes Authorization header back in error body
		const cmd = unwrap(parseGetBotInput('bot-1'));
		const authFail = await client.execute(cmd);
		assert.equal(authFail.ok, false);
		if (!authFail.ok) {
			assert.equal(authFail.error.kind, 'unauthorized');
			assert.equal(authFail.error.statusCode, 401);
			assert.equal(authFail.error.message.includes(leakedToken), false);
			assert.equal((authFail.error.detail ?? '').includes(leakedToken), false);
			assert.equal(authFail.error.message.includes('[REDACTED]'), true);
		}

		// 400 with Recall.ai error code
		const authedClient = createClient();
		server.setNextForcedResponse({
			status: 400,
			body: JSON.stringify({
				code: 'teams_blacklisted_tenant',
				detail: 'Tenant disallows bots.',
			}),
		});
		const badReq = await authedClient.execute(cmd);
		assert.equal(badReq.ok, false);
		if (!badReq.ok) {
			assert.equal(badReq.error.kind, 'bad_request');
			assert.equal(badReq.error.errorCode, 'teams_blacklisted_tenant');
		}

		// 402 insufficient balance
		server.setNextForcedResponse({ status: 402, body: JSON.stringify({ detail: 'Low credit' }) });
		const lowBal = await authedClient.execute(cmd);
		assert.equal(lowBal.ok, false);
		if (!lowBal.ok) {
			assert.equal(lowBal.error.kind, 'insufficient_balance');
		}

		// 405 deleting already-dispatched bot
		const deleteDispatched = unwrap(parseRemoveBotInput('dispatched-bot', 'deleteScheduled'));
		const mna = await authedClient.execute(deleteDispatched);
		assert.equal(mna.ok, false);
		if (!mna.ok) {
			assert.equal(mna.error.kind, 'method_not_allowed');
			assert.equal(mna.error.statusCode, 405);
		}

		// 429 rate limited with Retry-After
		server.setNextForcedResponse({
			status: 429,
			headers: { 'retry-after': '12' },
			body: JSON.stringify({ detail: 'Request was throttled.' }),
		});
		const rateLimited = await authedClient.execute(cmd);
		assert.equal(rateLimited.ok, false);
		if (!rateLimited.ok) {
			assert.equal(rateLimited.error.kind, 'rate_limited');
			assert.equal(rateLimited.error.retryAfterSeconds, 12);
		}

		// 507 out of ad-hoc bots with Retry-After
		server.setNextForcedResponse({
			status: 507,
			headers: { 'retry-after': '30' },
			body: JSON.stringify({ detail: 'No warm ad-hoc bots available.' }),
		});
		const poolEmpty = await authedClient.execute(cmd);
		assert.equal(poolEmpty.ok, false);
		if (!poolEmpty.ok) {
			assert.equal(poolEmpty.error.kind, 'adhoc_pool_exhausted');
			assert.equal(poolEmpty.error.retryAfterSeconds, 30);
		}

		// Malformed 200 JSON body
		server.setNextForcedResponse({
			status: 200,
			body: '<html>not json</html>',
		});
		const badJson = await authedClient.execute(cmd);
		assert.equal(badJson.ok, false);
		if (!badJson.ok) {
			assert.equal(badJson.error.kind, 'invalid_response');
		}
	});

	it('executes RecallAi n8n node end-to-end across operations, continueOnFail, and metadata', async () => {
		const node = new RecallAi();
		assert.equal(node.description.usableAsTool, true);
		assert.equal(node.description.icon, 'file:recallai.svg');
		assert.equal(node.description.name, 'recallAi');

		const cred = new RecallAiApi();
		assert.equal(cred.name, 'recallAiApi');
		assert.equal(cred.authenticate.properties.headers?.Authorization, '=Token {{$credentials.apiKey}}');
		assert.equal(cred.test.request.url, '/api/v1/bot/');

		const harness = createExecuteHarness({
			credentials: {
				apiKey: TEST_SECRET,
				region: 'custom',
				customBaseUrl: server.baseUrl,
			},
			items: [
				{
					resource: 'calendarEventBot',
					operation: 'schedule',
					calendarEventId: 'cal-99',
					deduplicationKey: '2026-12-30-standup',
					botConfigJson: '{"bot_name":"Standup Recorder"}',
				},
				{
					resource: 'bot',
					operation: 'remove',
					botId: 'scheduled-bot-1',
					removeMode: 'deleteScheduled',
				},
				{
					resource: 'transcript',
					operation: 'create',
					recordingId: 'rec-77',
					providerPreset: 'recallai_async',
					languageCode: 'en',
				},
				{
					resource: 'recording',
					operation: 'pause',
					recordingBotId: 'bot-active-1',
				},
				{
					resource: 'bot',
					operation: 'get',
					botId: '../bad-traversal',
				},
			],
			continueOnFail: true,
		});

		const [output] = await node.execute.call(harness);
		assert.ok(output);
		assert.equal(output.length, 5);
		assert.equal(output[0]?.json.id, 'cal-99');
		assert.deepEqual(output[1]?.json, {
			deleted: true,
			bot_id: 'scheduled-bot-1',
			status_code: 204,
		});
		assert.equal(output[2]?.json.recording_id, 'rec-77');
		assert.equal(output[3]?.json.action, 'pause_recording');
		assert.equal(output[4]?.json.kind, 'invalid_id');
	});

	it('throws NodeOperationError with redacted secret when continueOnFail is false', async () => {
		const node = new RecallAi();
		const wrongToken = 'rk_wrong_secret_must_never_leak';
		const harness = createExecuteHarness({
			credentials: {
				apiKey: wrongToken,
				region: 'custom',
				customBaseUrl: server.baseUrl,
			},
			items: [
				{
					resource: 'bot',
					operation: 'get',
					botId: 'bot-1',
				},
			],
			continueOnFail: false,
		});

		await assert.rejects(
			async () => {
				await node.execute.call(harness);
			},
			(error: unknown) => {
				assert.ok(error instanceof Error);
				assert.equal(error.message.includes(wrongToken), false);
				assert.equal(error.message.includes('[REDACTED]'), true);
				return true;
			},
		);
	});
});

describe('Example workflow JSON integrity', () => {
	it('is valid importable n8n workflow JSON connecting Calendar Event -> Recall.ai -> Transcript -> LLM -> Slack & Notion', () => {
		const workflowPath = resolve(
			__dirname,
			'../../examples/calendar-event-bot-to-summary-slack-notion.workflow.json',
		);
		const raw = readFileSync(workflowPath, 'utf8');
		const parsed = JSON.parse(raw) as {
			name: string;
			nodes: Array<{ name: string; type: string }>;
			connections: Record<string, { main: Array<Array<{ node: string }>> }>;
		};

		assert.ok(parsed.name.includes('Recall.ai'));
		const nodeNames = new Set(parsed.nodes.map((n) => n.name));
		const nodeTypes = new Set(parsed.nodes.map((n) => n.type));

		assert.equal(nodeTypes.has('n8n-nodes-recallai.recallAi'), true);
		assert.equal(nodeTypes.has('n8n-nodes-base.slack'), true);
		assert.equal(nodeTypes.has('n8n-nodes-base.notion'), true);
		assert.equal(nodeTypes.has('@n8n/n8n-nodes-langchain.openAi'), true);

		for (const [source, outputs] of Object.entries(parsed.connections)) {
			assert.equal(nodeNames.has(source), true, `Unknown connection source: ${source}`);
			for (const branch of outputs.main) {
				for (const target of branch) {
					assert.equal(
						nodeNames.has(target.node),
						true,
						`Unknown connection target: ${target.node}`,
					);
				}
			}
		}

		// Ensure no real tokens or API keys leaked into example workflow
		assert.equal(/sk-[a-zA-Z0-9]{20,}|xoxb-|secret_[a-zA-Z0-9]{20,}/.test(raw), false);
	});
});
