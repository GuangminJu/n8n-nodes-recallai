import { err, ok, parseError, type ParseError, type Result } from './Result';

const ID_BRAND = Symbol('IdentifierBrand');
const ISO_DATETIME_REGEX =
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

export class ResourceId {
	readonly #value: string;

	private constructor(brand: typeof ID_BRAND, value: string) {
		if (brand !== ID_BRAND) {
			throw new Error('Use ResourceId.parse()');
		}
		this.#value = value;
	}

	public static parse(raw: unknown, field: string): Result<ResourceId, ParseError> {
		if (typeof raw !== 'string') {
			return err(parseError('missing', field, `${field} is required`));
		}

		const trimmed = raw.trim();
		if (trimmed.length === 0) {
			return err(parseError('missing', field, `${field} cannot be empty`));
		}

		if (trimmed.length > 128) {
			return err(
				parseError('invalid_length', field, `${field} must be at most 128 characters`),
			);
		}

		if (/[\/\\?#%\s]/.test(trimmed) || trimmed.includes('..')) {
			return err(
				parseError(
					'invalid_id',
					field,
					`${field} must be a single path-safe identifier without slashes, query delimiters, or whitespace`,
				),
			);
		}

		return ok(new ResourceId(ID_BRAND, trimmed));
	}

	public toString(): string {
		return this.#value;
	}
}

export class MeetingUrl {
	readonly #value: string;

	private constructor(brand: typeof ID_BRAND, value: string) {
		if (brand !== ID_BRAND) {
			throw new Error('Use MeetingUrl.parse()');
		}
		this.#value = value;
	}

	public static parse(raw: unknown, field = 'meetingUrl'): Result<MeetingUrl, ParseError> {
		if (typeof raw !== 'string' || raw.trim().length === 0) {
			return err(parseError('missing', field, `${field} is required`));
		}

		const trimmed = raw.trim();
		let parsed: URL;
		try {
			parsed = new URL(trimmed);
		} catch {
			return err(parseError('invalid_url', field, `${field} must be a valid meeting URL`));
		}

		if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
			return err(
				parseError('invalid_url', field, `${field} must use http:// or https:// protocol`),
			);
		}

		return ok(new MeetingUrl(ID_BRAND, trimmed));
	}

	public toString(): string {
		return this.#value;
	}
}

export class DeduplicationKey {
	readonly #value: string;

	private constructor(brand: typeof ID_BRAND, value: string) {
		if (brand !== ID_BRAND) {
			throw new Error('Use DeduplicationKey.parse()');
		}
		this.#value = value;
	}

	public static parse(
		raw: unknown,
		field = 'deduplicationKey',
	): Result<DeduplicationKey, ParseError> {
		if (typeof raw !== 'string') {
			return err(parseError('missing', field, `${field} is required`));
		}

		const trimmed = raw.trim();
		if (trimmed.length === 0) {
			return err(parseError('missing', field, `${field} cannot be empty`));
		}

		if (trimmed.length > 2000) {
			return err(
				parseError('invalid_length', field, `${field} must be at most 2000 characters`),
			);
		}

		return ok(new DeduplicationKey(ID_BRAND, trimmed));
	}

	public toString(): string {
		return this.#value;
	}
}

export class IsoTimestamp {
	readonly #value: string;

	private constructor(brand: typeof ID_BRAND, value: string) {
		if (brand !== ID_BRAND) {
			throw new Error('Use IsoTimestamp.parse()');
		}
		this.#value = value;
	}

	public static parse(raw: unknown, field: string): Result<IsoTimestamp, ParseError> {
		if (typeof raw !== 'string' || raw.trim().length === 0) {
			return err(parseError('missing', field, `${field} is required`));
		}

		const trimmed = raw.trim();
		if (!ISO_DATETIME_REGEX.test(trimmed) || Number.isNaN(Date.parse(trimmed))) {
			return err(
				parseError(
					'invalid_timestamp',
					field,
					`${field} must be a valid ISO-8601 timestamp with timezone (e.g. 2026-12-30T15:00:00Z)`,
				),
			);
		}

		return ok(new IsoTimestamp(ID_BRAND, trimmed));
	}

	public toString(): string {
		return this.#value;
	}
}

export class PageNumber {
	readonly #value: number;

	private constructor(brand: typeof ID_BRAND, value: number) {
		if (brand !== ID_BRAND) {
			throw new Error('Use PageNumber.parse()');
		}
		this.#value = value;
	}

	public static parse(raw: unknown, field = 'page'): Result<PageNumber, ParseError> {
		let parsed: number;
		if (typeof raw === 'number') {
			parsed = raw;
		} else if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
			parsed = Number(raw.trim());
		} else {
			return err(parseError('invalid_number', field, `${field} must be a positive integer`));
		}

		if (!Number.isInteger(parsed) || parsed < 1) {
			return err(parseError('invalid_number', field, `${field} must be an integer >= 1`));
		}

		return ok(new PageNumber(ID_BRAND, parsed));
	}

	public toNumber(): number {
		return this.#value;
	}

	public toString(): string {
		return String(this.#value);
	}
}
