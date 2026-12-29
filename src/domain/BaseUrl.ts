import { err, ok, parseError, type ParseError, type Result } from './Result';

export const RECALL_REGIONS = [
	'us-west-2',
	'us-east-1',
	'eu-central-1',
	'ap-northeast-1',
] as const;

export type RecallRegion = (typeof RECALL_REGIONS)[number];

export const RECALL_REGION_LABELS: Readonly<Record<RecallRegion, string>> = {
	'us-west-2': 'US West (us-west-2.recall.ai)',
	'us-east-1': 'US East (us-east-1.recall.ai)',
	'eu-central-1': 'EU Frankfurt (eu-central-1.recall.ai)',
	'ap-northeast-1': 'Asia Tokyo (ap-northeast-1.recall.ai)',
};

const BASE_URL_CONSTRUCTION = Symbol('BaseUrlConstruction');
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function isRecallRegion(value: string): value is RecallRegion {
	return (RECALL_REGIONS as readonly string[]).includes(value);
}

export class BaseUrl {
	readonly #normalized: string;

	private constructor(brand: typeof BASE_URL_CONSTRUCTION, normalized: string) {
		if (brand !== BASE_URL_CONSTRUCTION) {
			throw new Error('Use BaseUrl.fromRegion() or BaseUrl.parseCustom()');
		}
		this.#normalized = normalized;
	}

	public static fromRegion(rawRegion: unknown, field = 'region'): Result<BaseUrl, ParseError> {
		if (typeof rawRegion !== 'string' || rawRegion.trim().length === 0) {
			return err(parseError('missing', field, `${field} is required`));
		}

		const normalized = rawRegion.trim().toLowerCase();
		if (!isRecallRegion(normalized)) {
			return err(
				parseError(
					'invalid_region',
					field,
					`${field} must be one of: ${RECALL_REGIONS.join(', ')}`,
				),
			);
		}

		return ok(new BaseUrl(BASE_URL_CONSTRUCTION, `https://${normalized}.recall.ai`));
	}

	public static parseCustom(
		rawUrl: unknown,
		field = 'customBaseUrl',
	): Result<BaseUrl, ParseError> {
		if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
			return err(parseError('missing', field, `${field} is required when region is "custom"`));
		}

		const trimmed = rawUrl.trim();
		let parsed: URL;
		try {
			parsed = new URL(trimmed);
		} catch {
			return err(parseError('invalid_url', field, `${field} must be a valid URL`));
		}

		const isLoopback = LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
		if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
			return err(
				parseError(
					'invalid_url',
					field,
					`${field} must use https:// (http:// is permitted only for loopback hosts)`,
				),
			);
		}

		if (parsed.username !== '' || parsed.password !== '') {
			return err(
				parseError('invalid_url', field, `${field} must not include embedded credentials`),
			);
		}

		if (parsed.search !== '' || parsed.hash !== '') {
			return err(
				parseError('invalid_url', field, `${field} must not include query or hash fragments`),
			);
		}

		const cleanPath = parsed.pathname.replace(/\/+$/, '');
		return ok(new BaseUrl(BASE_URL_CONSTRUCTION, `${parsed.origin}${cleanPath}`));
	}

	public static fromCredential(
		rawRegion: unknown,
		rawCustomBaseUrl?: unknown,
	): Result<BaseUrl, ParseError> {
		if (typeof rawRegion === 'string' && rawRegion.trim().toLowerCase() === 'custom') {
			return BaseUrl.parseCustom(rawCustomBaseUrl, 'customBaseUrl');
		}
		return BaseUrl.fromRegion(rawRegion, 'region');
	}

	public resolve(apiPath: string, query?: ReadonlyArray<readonly [string, string]>): string {
		const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
		const url = new URL(`${this.#normalized}${normalizedPath}`);
		if (query !== undefined) {
			for (const [key, value] of query) {
				url.searchParams.append(key, value);
			}
		}
		return url.toString();
	}

	public toString(): string {
		return this.#normalized;
	}
}
