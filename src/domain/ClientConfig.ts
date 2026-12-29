import { ApiToken } from './ApiToken';
import { BaseUrl } from './BaseUrl';
import { err, ok, parseError, type ParseError, type Result } from './Result';

export const DEFAULT_TIMEOUT_MS = 30_000;
const MIN_TIMEOUT_MS = 1_000;
const MAX_TIMEOUT_MS = 300_000;

export interface RawClientConfigInput {
	readonly apiKey: unknown;
	readonly region: unknown;
	readonly customBaseUrl?: unknown;
	readonly timeoutMs?: unknown;
}

const CONFIG_BRAND = Symbol('ClientConfigBrand');

export class ClientConfig {
	public readonly baseUrl: BaseUrl;
	public readonly token: ApiToken;
	public readonly timeoutMs: number;

	private constructor(
		brand: typeof CONFIG_BRAND,
		baseUrl: BaseUrl,
		token: ApiToken,
		timeoutMs: number,
	) {
		if (brand !== CONFIG_BRAND) {
			throw new Error('Use ClientConfig.parse()');
		}
		this.baseUrl = baseUrl;
		this.token = token;
		this.timeoutMs = timeoutMs;
	}

	public static parse(input: RawClientConfigInput): Result<ClientConfig, ParseError> {
		const tokenResult = ApiToken.parse(input.apiKey, 'apiKey');
		if (!tokenResult.ok) {
			return tokenResult;
		}

		const baseUrlResult = BaseUrl.fromCredential(input.region, input.customBaseUrl);
		if (!baseUrlResult.ok) {
			return baseUrlResult;
		}

		let timeoutMs = DEFAULT_TIMEOUT_MS;
		if (input.timeoutMs !== undefined && input.timeoutMs !== null && input.timeoutMs !== '') {
			if (
				typeof input.timeoutMs !== 'number' ||
				!Number.isInteger(input.timeoutMs) ||
				input.timeoutMs < MIN_TIMEOUT_MS ||
				input.timeoutMs > MAX_TIMEOUT_MS
			) {
				return err(
					parseError(
						'invalid_number',
						'timeoutMs',
						`timeoutMs must be an integer between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS}`,
					),
				);
			}
			timeoutMs = input.timeoutMs;
		}

		return ok(
			new ClientConfig(CONFIG_BRAND, baseUrlResult.value, tokenResult.value, timeoutMs),
		);
	}
}
