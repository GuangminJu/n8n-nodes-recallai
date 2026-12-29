# n8n-nodes-recallai

Community [n8n](https://n8n.io) node for the [Recall.ai](https://www.recall.ai) meeting bot, recording, transcript, and Calendar V2 event bot API, written in strict TypeScript with zero external runtime dependencies and `usableAsTool: true` for n8n AI Agent workflows.

Because it ships with no external runtime dependencies (only `peerDependencies: { "n8n-workflow": ">=1.0.0" }` and native Node `fetch`), it satisfies n8n Cloud's dependency requirement for verified community nodes.

## Operations

| Resource | Operation | Recall.ai Endpoint | Notes |
| --- | --- | --- | --- |
| **Bot** | Create | `POST /api/v1/bot/` | `meeting_url`, optional `bot_name`, `join_at` (ISO-8601), `recording_config`, `metadata`, and `additionalBody` fields |
| **Bot** | Get | `GET /api/v1/bot/{id}/` | Retrieve bot details by UUID |
| **Bot** | List | `GET /api/v1/bot/` | Filter by `meeting_url`, `status`, `platform`, `join_at_after`/`before`, `page`, `use_cursor`, and `metadata__<key>` |
| **Bot** | Remove | `POST /api/v1/bot/{id}/leave_call/` or `DELETE /api/v1/bot/{id}/` | Explicit `removeMode`: `leaveCall` ejects an active bot in a call; `deleteScheduled` deletes an unjoined scheduled bot (`204 No Content`) |
| **Recording** | Start | `POST /api/v1/bot/{id}/start_recording/` | Optional `recording_config` JSON body |
| **Recording** | Stop | `POST /api/v1/bot/{id}/stop_recording/` | End the current recording |
| **Recording** | Pause | `POST /api/v1/bot/{id}/pause_recording/` | Pause active recording |
| **Recording** | Resume | `POST /api/v1/bot/{id}/resume_recording/` | Resume paused recording |
| **Transcript** | Create | `POST /api/v1/recording/{id}/create_transcript/` | Built-in `recallai_async` preset (with optional `language_code`) or custom `provider` JSON, plus optional `diarization` and `metadata` |
| **Transcript** | Get | `GET /api/v1/transcript/{id}/` | Retrieve transcript artifact by UUID |
| **Calendar Event Bot** | Schedule | `POST /api/v2/calendar-events/{id}/bot/` | Calendar V2 endpoint; requires `deduplication_key` (`1`–`2000` chars) and `bot_config` JSON |
| **Calendar Event Bot** | Unschedule | `DELETE /api/v2/calendar-events/{id}/bot/` | Calendar V2 endpoint to remove a scheduled bot from a calendar event |

Supports multi-item execution with `pairedItem` tracking, `continueOnFail`, Recall.ai error envelope + `Retry-After` parsing (including `429` and `507` ad-hoc bot pool exhaustion), and strict boundary validation before requests leave n8n.

## Credentials (`RecallAiApi`)

- **Region**: Workspace-scoped Recall.ai region (`us-west-2`, `us-east-1`, `eu-central-1`, `ap-northeast-1` resolving to `https://{region}.recall.ai`), or **Custom Base URL** (HTTPS required; HTTP permitted only for loopback hosts).
- **API Key**: Raw Recall.ai API key without the `Token ` prefix (password-masked in n8n and sent as `Authorization: Token <apiKey>`).

The credential test calls `GET /api/v1/bot/?page=1`.

## Secret Handling

`ApiToken` stores the key in an ECMAScript private `#value` field, rejects accidental `Token ` prefixes, whitespace, and control characters, returns `[REDACTED]` from `toString()` / `toJSON()` and `ApiToken([REDACTED])` from `util.inspect`, and scrubs raw and URL-encoded token occurrences from HTTP errors and `continueOnFail` item payloads.

## Example Workflow

`examples/calendar-event-bot-to-summary-slack-notion.workflow.json` is an importable 8-node n8n workflow: Calendar Event Webhook -> Schedule Recall.ai Bot (Calendar V2), plus Recording Done Webhook -> Create Async Transcript -> Get Transcript Artifact -> LLM Meeting Summary -> Slack & Notion.

## Build & Test

Requires Node.js `>=18.17.0`.

```bash
npm install
npm run typecheck
npm run build
npm test
```

`npm test` compiles the test suite and runs 11 `node:test` specs across 6 suites against a local mock Recall.ai HTTP server (covering all 12 v1 + Calendar V2 endpoints, explicit `leaveCall` vs `deleteScheduled` modes, error envelopes and `Retry-After`, `#value` secret redaction, and example workflow validation).

## Local Install in Self-Hosted n8n

```bash
npm run build
npm pack
# Install the generated tarball into your n8n custom nodes directory (e.g. ~/.n8n/custom)
```

## License

MIT
