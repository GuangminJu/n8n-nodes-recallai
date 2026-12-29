import type { ClientConfig } from '../domain/ClientConfig';
import { err, ok, type JsonValue, type Result } from '../domain/Result';
import type { HttpRequestSpec } from '../operations/HttpRequestSpec';
import { buildHttpRequest, type RecallCommand } from '../operations/OperationRouter';
import { FetchHttpExecutor, type HttpExecutor, type RawHttpResponse } from './HttpTransport';
import {
	buildInvalidResponseFailure,
	buildNetworkFailure,
	buildRecallHttpFailure,
	type RecallFailure,
} from './RecallError';

export interface RecallResponse {
	readonly status: number;
	readonly data: JsonValue;
}

export class RecallClient {
	readonly #config: ClientConfig;
	readonly #executor: HttpExecutor;

	public constructor(config: ClientConfig, executor: HttpExecutor = new FetchHttpExecutor()) {
		this.#config = config;
		this.#executor = executor;
	}

	public async execute(command: RecallCommand): Promise<Result<RecallResponse, RecallFailure>> {
		return this.executeSpec(buildHttpRequest(command));
	}

	public async executeSpec(spec: HttpRequestSpec): Promise<Result<RecallResponse, RecallFailure>> {
		const url = this.#config.baseUrl.resolve(spec.path, spec.query);
		const headers: Record<string, string> = {
			Authorization: this.#config.token.toAuthorizationHeader(),
			Accept: 'application/json',
		};

		let body: string | undefined;
		if (spec.body !== undefined) {
			headers['Content-Type'] = 'application/json';
			body = JSON.stringify(spec.body);
		}

		let rawResponse: RawHttpResponse;
		try {
			rawResponse = await this.#executor.execute({
				url,
				method: spec.method,
				headers,
				timeoutMs: this.#config.timeoutMs,
				...(body !== undefined ? { body } : {}),
			});
		} catch (cause) {
			return err(buildNetworkFailure(cause, this.#config.token));
		}

		if (rawResponse.status < 200 || rawResponse.status >= 300) {
			return err(
				buildRecallHttpFailure(
					rawResponse.status,
					rawResponse.headers,
					rawResponse.bodyText,
					this.#config.token,
				),
			);
		}

		if (rawResponse.status === 204 || rawResponse.bodyText.trim().length === 0) {
			return ok({ status: rawResponse.status, data: null });
		}

		try {
			const parsed = JSON.parse(rawResponse.bodyText) as JsonValue;
			return ok({ status: rawResponse.status, data: parsed });
		} catch (cause) {
			const detail = cause instanceof Error ? cause.message : 'malformed JSON';
			return err(buildInvalidResponseFailure(rawResponse.status, detail, this.#config.token));
		}
	}
}
