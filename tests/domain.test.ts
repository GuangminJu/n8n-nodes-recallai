import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inspect } from 'node:util';
import { ApiToken } from '../src/domain/ApiToken';
import { BaseUrl, RECALL_REGIONS } from '../src/domain/BaseUrl';
import { ClientConfig } from '../src/domain/ClientConfig';
import {
	DeduplicationKey,
	IsoTimestamp,
	MeetingUrl,
	PageNumber,
	ResourceId,
} from '../src/domain/Identifiers';
import {
	parseCreateBotInput,
	parseListBotsInput,
	parseRemoveBotInput,
} from '../src/operations/BotOperations';
import { parseScheduleCalendarEventBotInput } from '../src/operations/CalendarEventBotOperations';
import { buildHttpRequest } from '../src/operations/OperationRouter';
import { parseStartRecordingInput } from '../src/operations/RecordingOperations';
import { parseCreateTranscriptInput } from '../src/operations/TranscriptOperations';

describe('ApiToken boundary parsing and #value secret redaction', () => {
	it('keeps secret opaque across stringification, JSON, inspect, and property enumeration', () => {
		const secret = 'recall_live_super_secret_987654321';
		const parsed = ApiToken.parse(`  ${secret}  `);
		assert.equal(parsed.ok, true);
		if (!parsed.ok) return;

		const token = parsed.value;
		assert.equal(token.toAuthorizationHeader(), `Token ${secret}`);
		assert.equal(String(token), '[REDACTED]');
		assert.equal(token.toString(), '[REDACTED]');
		assert.equal(JSON.stringify({ token }), '{"token":"[REDACTED]"}');
		assert.equal(inspect(token), 'ApiToken([REDACTED])');
		assert.deepEqual(Object.keys(token), []);
		assert.deepEqual(Object.getOwnPropertyNames(token), []);
		assert.equal(Object.values(token).includes(secret), false);

		const leaked = `Upstream failed with key=${secret} and encoded=${encodeURIComponent(secret)}`;
		const sanitized = token.redact(leaked);
		assert.equal(sanitized.includes(secret), false);
		assert.equal(sanitized, 'Upstream failed with key=[REDACTED] and encoded=[REDACTED]');
	});

	it('rejects empty tokens, control chars, whitespace, and accidental Token prefix', () => {
		for (const bad of ['', '   ', null, undefined, 42]) {
			const result = ApiToken.parse(bad);
			assert.equal(result.ok, false);
			if (!result.ok) {
				assert.equal(result.error.kind, 'missing');
			}
		}

		for (const bad of ['abc\ndef', 'abc\rdef', 'Token my_secret', 'my secret']) {
			const result = ApiToken.parse(bad);
			assert.equal(result.ok, false);
			if (!result.ok) {
				assert.equal(result.error.kind, 'invalid_token');
			}
		}
	});
});

describe('BaseUrl region and custom URL validation', () => {
	it('resolves all four official Recall.ai regional hostnames', () => {
		for (const region of RECALL_REGIONS) {
			const result = BaseUrl.fromRegion(region);
			assert.equal(result.ok, true);
			if (result.ok) {
				assert.equal(result.value.toString(), `https://${region}.recall.ai`);
				assert.equal(
					result.value.resolve('/api/v1/bot/'),
					`https://${region}.recall.ai/api/v1/bot/`,
				);
			}
		}
	});

	it('rejects unknown regions and insecure remote custom URLs while permitting loopback HTTP', () => {
		assert.equal(BaseUrl.fromRegion('mars-west-1').ok, false);
		assert.equal(BaseUrl.parseCustom('http://us-west-2.recall.ai').ok, false);
		assert.equal(BaseUrl.parseCustom('https://user:pass@us-west-2.recall.ai').ok, false);
		assert.equal(BaseUrl.parseCustom('https://us-west-2.recall.ai?foo=bar').ok, false);
		assert.equal(BaseUrl.parseCustom('https://us-west-2.recall.ai#frag').ok, false);

		const loopback = BaseUrl.fromCredential('custom', 'http://127.0.0.1:8787/');
		assert.equal(loopback.ok, true);
		if (loopback.ok) {
			assert.equal(loopback.value.toString(), 'http://127.0.0.1:8787');
		}

		const customHttps = BaseUrl.fromCredential('custom', 'https://proxy.example.com/recall///');
		assert.equal(customHttps.ok, true);
		if (customHttps.ok) {
			assert.equal(customHttps.value.toString(), 'https://proxy.example.com/recall');
		}
	});
});

describe('Domain identifiers and ClientConfig', () => {
	it('blocks path traversal and malformed inputs at the boundary', () => {
		assert.equal(ResourceId.parse('../admin', 'botId').ok, false);
		assert.equal(ResourceId.parse('bot/123', 'botId').ok, false);
		assert.equal(ResourceId.parse('bot?x=1', 'botId').ok, false);
		assert.equal(ResourceId.parse('bot 123', 'botId').ok, false);
		assert.equal(ResourceId.parse('a'.repeat(129), 'botId').ok, false);
		assert.equal(ResourceId.parse('3fa85f64-5717-4562-b3fc-2c963f66afa6', 'botId').ok, true);

		assert.equal(MeetingUrl.parse('javascript:alert(1)').ok, false);
		assert.equal(MeetingUrl.parse('https://meet.google.com/abc-defg-hij').ok, true);

		assert.equal(DeduplicationKey.parse('').ok, false);
		assert.equal(DeduplicationKey.parse('x'.repeat(2001)).ok, false);
		assert.equal(DeduplicationKey.parse('2026-12-30-standup').ok, true);

		assert.equal(IsoTimestamp.parse('2026-12-30', 'joinAt').ok, false);
		assert.equal(IsoTimestamp.parse('2026-12-30T15:00:00Z', 'joinAt').ok, true);

		assert.equal(PageNumber.parse(0).ok, false);
		assert.equal(PageNumber.parse(-2).ok, false);
		assert.equal(PageNumber.parse('3').ok, true);

		assert.equal(
			ClientConfig.parse({ apiKey: 'secret', region: 'us-west-2', timeoutMs: 500 }).ok,
			false,
		);
		assert.equal(
			ClientConfig.parse({ apiKey: 'secret', region: 'eu-central-1', timeoutMs: 5000 }).ok,
			true,
		);
	});
});

describe('Pure operation request builders (functional core)', () => {
	it('builds exact HTTP request specs without side effects', () => {
		const listResult = parseListBotsInput({
			status: 'in_call_recording, done',
			platform: ['zoom', 'google_meet'],
			joinAtAfter: '2026-12-01T00:00:00Z',
			page: 2,
			metadataFilters: '{"customer_id":"acct_42","env":"prod"}',
		});
		assert.equal(listResult.ok, true);
		if (listResult.ok) {
			const spec = buildHttpRequest(listResult.value);
			assert.equal(spec.method, 'GET');
			assert.equal(spec.path, '/api/v1/bot/');
			assert.deepEqual(spec.query, [
				['status', 'in_call_recording'],
				['status', 'done'],
				['platform', 'zoom'],
				['platform', 'google_meet'],
				['join_at_after', '2026-12-01T00:00:00Z'],
				['page', '2'],
				['metadata__customer_id', 'acct_42'],
				['metadata__env', 'prod'],
			]);
		}

		const createBot = parseCreateBotInput({
			meetingUrl: 'https://zoom.us/j/123456789',
			botName: 'AI Recorder',
			additionalBody: '{"meeting_url":"https://should-be-overridden.example","chat":{"on_bot_join":{"send_to":"everyone"}}}',
		});
		assert.equal(createBot.ok, true);
		if (createBot.ok) {
			const spec = buildHttpRequest(createBot.value);
			assert.equal(spec.method, 'POST');
			assert.equal(spec.path, '/api/v1/bot/');
			assert.equal(spec.body?.meeting_url, 'https://zoom.us/j/123456789');
			assert.equal(spec.body?.bot_name, 'AI Recorder');
		}

		const leave = parseRemoveBotInput('bot-1', 'leaveCall');
		const del = parseRemoveBotInput('bot-1', 'deleteScheduled');
		assert.equal(leave.ok && buildHttpRequest(leave.value).path, '/api/v1/bot/bot-1/leave_call/');
		assert.equal(del.ok && buildHttpRequest(del.value).method, 'DELETE');

		const startRec = parseStartRecordingInput(
			'bot-1',
			'{"transcript":{"provider":{"recallai_streaming":{}}}}',
		);
		assert.equal(startRec.ok, true);
		if (startRec.ok) {
			const spec = buildHttpRequest(startRec.value);
			assert.equal(spec.path, '/api/v1/bot/bot-1/start_recording/');
			assert.deepEqual(spec.body, {
				transcript: { provider: { recallai_streaming: {} } },
			});
		}

		const badTranscript = parseCreateTranscriptInput({
			recordingId: 'rec-1',
			provider: '{}',
		});
		assert.equal(badTranscript.ok, false);

		const calSchedule = parseScheduleCalendarEventBotInput({
			calendarEventId: 'evt-1',
			deduplicationKey: '2026-12-30-key',
			botConfig: '{"bot_name":"Cal Bot"}',
		});
		assert.equal(calSchedule.ok, true);
		if (calSchedule.ok) {
			const spec = buildHttpRequest(calSchedule.value);
			assert.equal(spec.method, 'POST');
			assert.equal(spec.path, '/api/v2/calendar-events/evt-1/bot/');
			assert.deepEqual(spec.body, {
				deduplication_key: '2026-12-30-key',
				bot_config: { bot_name: 'Cal Bot' },
			});
		}
	});
});
