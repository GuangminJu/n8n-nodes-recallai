import { err, ok, parseError, type ParseError, type Result } from './Result';

const TOKEN_CONSTRUCTION = Symbol('ApiTokenConstruction');
const REDACTED = '[REDACTED]';
const INSPECT_SYMBOL = Symbol.for('nodejs.util.inspect.custom');

export class ApiToken {
	readonly #value: string;

	private constructor(brand: typeof TOKEN_CONSTRUCTION, value: string) {
		if (brand !== TOKEN_CONSTRUCTION) {
			throw new Error('Use ApiToken.parse() to construct an ApiToken');
		}
		this.#value = value;
	}

	public static parse(raw: unknown, field = 'apiKey'): Result<ApiToken, ParseError> {
		if (typeof raw !== 'string') {
			return err(parseError('missing', field, `${field} is required`));
		}

		const trimmed = raw.trim();
		if (trimmed.length === 0) {
			return err(parseError('missing', field, `${field} cannot be empty`));
		}

		if (/[\r\n\0]/.test(trimmed)) {
			return err(
				parseError(
					'invalid_token',
					field,
					`${field} must not contain control or newline characters`,
				),
			);
		}

		if (/^token\s+/i.test(trimmed)) {
			return err(
				parseError(
					'invalid_token',
					field,
					`${field} must be the raw Recall.ai API key without the "Token " prefix`,
				),
			);
		}

		if (/\s/.test(trimmed)) {
			return err(parseError('invalid_token', field, `${field} must not contain whitespace`));
		}

		return ok(new ApiToken(TOKEN_CONSTRUCTION, trimmed));
	}

	public toAuthorizationHeader(): string {
		return `Token ${this.#value}`;
	}

	public redact(text: string): string {
		if (text.length === 0) {
			return text;
		}
		let sanitized = text.split(this.#value).join(REDACTED);
		const encoded = encodeURIComponent(this.#value);
		if (encoded !== this.#value) {
			sanitized = sanitized.split(encoded).join(REDACTED);
		}
		return sanitized;
	}

	public toString(): string {
		return REDACTED;
	}

	public toJSON(): string {
		return REDACTED;
	}

	public [INSPECT_SYMBOL](): string {
		return `ApiToken(${REDACTED})`;
	}
}
