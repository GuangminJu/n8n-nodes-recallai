import type { HttpMethod } from '../operations/HttpRequestSpec';

export interface RawHttpRequest {
	readonly url: string;
	readonly method: HttpMethod;
	readonly headers: Readonly<Record<string, string>>;
	readonly body?: string;
	readonly timeoutMs: number;
}

export interface RawHttpResponse {
	readonly status: number;
	readonly headers: Readonly<Record<string, string>>;
	readonly bodyText: string;
}

export interface HttpExecutor {
	execute(request: RawHttpRequest): Promise<RawHttpResponse>;
}

export class FetchHttpExecutor implements HttpExecutor {
	public async execute(request: RawHttpRequest): Promise<RawHttpResponse> {
		const init: RequestInit = {
			method: request.method,
			headers: request.headers,
			signal: AbortSignal.timeout(request.timeoutMs),
			...(request.body !== undefined ? { body: request.body } : {}),
		};

		const response = await fetch(request.url, init);
		const bodyText = await response.text();
		const headers: Record<string, string> = {};
		response.headers.forEach((value, key) => {
			headers[key.toLowerCase()] = value;
		});

		return {
			status: response.status,
			headers,
			bodyText,
		};
	}
}
