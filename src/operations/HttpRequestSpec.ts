import type { JsonObject } from '../domain/Result';

export type HttpMethod = 'GET' | 'POST' | 'DELETE';

export interface HttpRequestSpec {
	readonly method: HttpMethod;
	readonly path: string;
	readonly query?: ReadonlyArray<readonly [string, string]>;
	readonly body?: JsonObject;
}
