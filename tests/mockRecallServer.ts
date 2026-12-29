import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface RecordedRequest {
	readonly method: string;
	readonly path: string;
	readonly queryEntries: ReadonlyArray<readonly [string, string]>;
	readonly headers: Readonly<Record<string, string | undefined>>;
	readonly bodyText: string;
	readonly bodyJson: unknown;
}

export interface ForcedResponse {
	readonly status: number;
	readonly headers?: Readonly<Record<string, string>>;
	readonly body: string;
}

export class MockRecallServer {
	readonly #expectedToken: string;
	readonly #server: Server;
	readonly #requests: RecordedRequest[] = [];
	#baseUrl = '';
	#nextForcedResponse: ForcedResponse | undefined;

	public constructor(expectedToken: string) {
		this.#expectedToken = expectedToken;
		this.#server = createServer((req, res) => {
			void this.#handle(req, res);
		});
	}

	public async start(): Promise<void> {
		await new Promise<void>((resolve, reject) => {
			this.#server.once('error', reject);
			this.#server.listen(0, '127.0.0.1', () => {
				this.#server.off('error', reject);
				const address = this.#server.address() as AddressInfo;
				this.#baseUrl = `http://127.0.0.1:${address.port}`;
				resolve();
			});
		});
	}

	public async stop(): Promise<void> {
		await new Promise<void>((resolve, reject) => {
			this.#server.close((error) => {
				if (error) {
					reject(error);
					return;
				}
				resolve();
			});
		});
	}

	public get baseUrl(): string {
		return this.#baseUrl;
	}

	public get requests(): readonly RecordedRequest[] {
		return this.#requests;
	}

	public clearRequests(): void {
		this.#requests.length = 0;
	}

	public setNextForcedResponse(response: ForcedResponse | undefined): void {
		this.#nextForcedResponse = response;
	}

	async #handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
		const chunks: Buffer[] = [];
		for await (const chunk of req) {
			chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
		}
		const bodyText = Buffer.concat(chunks).toString('utf8');
		let bodyJson: unknown = undefined;
		if (bodyText.trim().length > 0) {
			try {
				bodyJson = JSON.parse(bodyText);
			} catch {
				bodyJson = undefined;
			}
		}

		const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
		const headers: Record<string, string | undefined> = {};
		for (const [key, value] of Object.entries(req.headers)) {
			headers[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value;
		}

		this.#requests.push({
			method: req.method ?? 'GET',
			path: parsedUrl.pathname,
			queryEntries: Array.from(parsedUrl.searchParams.entries()),
			headers,
			bodyText,
			bodyJson,
		});

		if (this.#nextForcedResponse !== undefined) {
			const forced = this.#nextForcedResponse;
			this.#nextForcedResponse = undefined;
			res.writeHead(forced.status, {
				'content-type': 'application/json',
				...(forced.headers ?? {}),
			});
			res.end(forced.body);
			return;
		}

		const authHeader = headers.authorization;
		if (authHeader !== `Token ${this.#expectedToken}`) {
			this.#sendJson(res, 401, {
				detail: `Invalid token header received: ${authHeader ?? 'none'}`,
			});
			return;
		}

		const method = req.method ?? 'GET';
		const path = parsedUrl.pathname;

		// Bot lifecycle
		if (method === 'POST' && path === '/api/v1/bot/') {
			const body = (bodyJson ?? {}) as Record<string, unknown>;
			this.#sendJson(res, 201, {
				id: 'bot-1111-2222-3333-444444444444',
				meeting_url: body.meeting_url ?? null,
				bot_name: body.bot_name ?? 'Meeting Notetaker',
				join_at: body.join_at ?? null,
				metadata: body.metadata ?? {},
				status_changes: [{ code: 'ready' }],
			});
			return;
		}

		if (method === 'GET' && path === '/api/v1/bot/') {
			this.#sendJson(res, 200, {
				next: null,
				previous: null,
				results: [
					{
						id: 'bot-1111-2222-3333-444444444444',
						bot_name: 'Meeting Notetaker',
					},
				],
			});
			return;
		}

		const botMatch = /^\/api\/v1\/bot\/([^/]+)\/$/.exec(path);
		if (botMatch !== null) {
			const botId = botMatch[1]!;
			if (method === 'GET') {
				if (botId === 'missing-bot') {
					this.#sendJson(res, 404, { detail: 'Not found.' });
					return;
				}
				this.#sendJson(res, 200, {
					id: botId,
					bot_name: 'Meeting Notetaker',
					recordings: [{ id: 'rec-aaaa-bbbb' }],
				});
				return;
			}
			if (method === 'DELETE') {
				if (botId === 'dispatched-bot') {
					this.#sendJson(res, 405, {
						detail: 'Cannot delete a bot that has already been dispatched.',
					});
					return;
				}
				res.writeHead(204);
				res.end();
				return;
			}
		}

		const botActionMatch = /^\/api\/v1\/bot\/([^/]+)\/(leave_call|start_recording|stop_recording|pause_recording|resume_recording)\/$/.exec(
			path,
		);
		if (botActionMatch !== null && method === 'POST') {
			const botId = botActionMatch[1]!;
			const action = botActionMatch[2]!;
			this.#sendJson(res, 200, {
				id: botId,
				action,
				applied_config: bodyJson ?? null,
			});
			return;
		}

		// Transcripts
		const createTranscriptMatch = /^\/api\/v1\/recording\/([^/]+)\/create_transcript\/$/.exec(
			path,
		);
		if (createTranscriptMatch !== null && method === 'POST') {
			const recordingId = createTranscriptMatch[1]!;
			this.#sendJson(res, 200, {
				id: 'tr-9999-8888-7777',
				recording_id: recordingId,
				status: { code: 'processing' },
				request_echo: bodyJson ?? null,
			});
			return;
		}

		const getTranscriptMatch = /^\/api\/v1\/transcript\/([^/]+)\/$/.exec(path);
		if (getTranscriptMatch !== null && method === 'GET') {
			const transcriptId = getTranscriptMatch[1]!;
			this.#sendJson(res, 200, {
				id: transcriptId,
				status: { code: 'done' },
				data: {
					download_url: 'https://us-west-2.recall.ai/downloads/transcript-sample.json',
				},
			});
			return;
		}

		// Calendar Event Bots (Calendar V2)
		const calBotMatch = /^\/api\/v2\/calendar-events\/([^/]+)\/bot\/$/.exec(path);
		if (calBotMatch !== null) {
			const calendarEventId = calBotMatch[1]!;
			if (method === 'POST') {
				const body = (bodyJson ?? {}) as Record<string, unknown>;
				this.#sendJson(res, 200, {
					id: calendarEventId,
					bots: [
						{
							bot_id: 'bot-cal-5555',
							deduplication_key: body.deduplication_key,
							bot_config: body.bot_config,
						},
					],
				});
				return;
			}
			if (method === 'DELETE') {
				this.#sendJson(res, 200, {
					id: calendarEventId,
					bots: [],
				});
				return;
			}
		}

		this.#sendJson(res, 404, { detail: `Unhandled route: ${method} ${path}` });
	}

	#sendJson(res: ServerResponse, status: number, payload: unknown): void {
		res.writeHead(status, { 'content-type': 'application/json' });
		res.end(JSON.stringify(payload));
	}
}
