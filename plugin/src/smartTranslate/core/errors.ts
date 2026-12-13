/*
 * SmartTranslate — typed error taxonomy.
 * Messages are user-facing and never contain prompts, message content or keys.
 */

export type TranslationErrorKind =
    | "missing-key"
    | "invalid-endpoint"
    | "unauthorized"
    | "rate-limit"
    | "server"
    | "network"
    | "timeout"
    | "bad-response"
    | "aborted"
    | "too-long";

const USER_MESSAGES: Record<TranslationErrorKind, string> = {
    "missing-key": "Add an API key in SmartTranslate settings.",
    "invalid-endpoint": "The endpoint must be a valid https URL.",
    unauthorized: "The endpoint rejected the API key.",
    "rate-limit": "Rate limited by the translation endpoint. Try again shortly.",
    server: "The translation endpoint failed. Try again later.",
    network: "Could not reach the translation endpoint.",
    timeout: "The translation request timed out.",
    "bad-response": "The endpoint returned an unusable response.",
    aborted: "The translation was cancelled.",
    "too-long": "The message is too long to translate."
};

const RETRYABLE: ReadonlySet<TranslationErrorKind> = new Set<TranslationErrorKind>([
    "rate-limit",
    "server",
    "network",
    "timeout"
]);

export interface TranslationErrorOptions {
    status?: number;
    /** Milliseconds to wait, derived from `Retry-After` when present. */
    retryAfterMs?: number;
}

export class TranslationError extends Error {
    readonly kind: TranslationErrorKind;
    readonly status?: number;
    readonly retryAfterMs?: number;

    constructor(kind: TranslationErrorKind, options: TranslationErrorOptions = {}) {
        super(USER_MESSAGES[kind]);
        this.name = "TranslationError";
        this.kind = kind;
        if (options.status !== undefined) this.status = options.status;
        if (options.retryAfterMs !== undefined) this.retryAfterMs = options.retryAfterMs;
    }

    get retryable(): boolean {
        return RETRYABLE.has(this.kind);
    }
}

export function userMessageFor(kind: TranslationErrorKind): string {
    return USER_MESSAGES[kind];
}

export function isTranslationError(error: unknown): error is TranslationError {
    return error instanceof TranslationError;
}

/** Normalizes unknown throwables for UI code without echoing their content. */
export function toTranslationError(error: unknown): TranslationError {
    if (isTranslationError(error)) return error;
    return new TranslationError("network");
}
