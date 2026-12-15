/*
 * SmartTranslate — typed error taxonomy.
 * Messages are user-facing and never contain prompts, message content or keys.
 */

import { t, type Locale, type MessageKey } from "./i18n";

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

const ERROR_KEYS: Record<TranslationErrorKind, MessageKey> = {
    "missing-key": "error.missing-key",
    "invalid-endpoint": "error.invalid-endpoint",
    unauthorized: "error.unauthorized",
    "rate-limit": "error.rate-limit",
    server: "error.server",
    network: "error.network",
    timeout: "error.timeout",
    "bad-response": "error.bad-response",
    aborted: "error.aborted",
    "too-long": "error.too-long"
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
        super(t("en", ERROR_KEYS[kind]));
        this.name = "TranslationError";
        this.kind = kind;
        if (options.status !== undefined) this.status = options.status;
        if (options.retryAfterMs !== undefined) this.retryAfterMs = options.retryAfterMs;
    }

    get retryable(): boolean {
        return RETRYABLE.has(this.kind);
    }
}

export function userMessageFor(kind: TranslationErrorKind, locale: Locale = "en"): string {
    return t(locale, ERROR_KEYS[kind]);
}

export function isTranslationError(error: unknown): error is TranslationError {
    return error instanceof TranslationError;
}

/** Normalizes unknown throwables for UI code without echoing their content. */
export function toTranslationError(error: unknown): TranslationError {
    if (isTranslationError(error)) return error;
    return new TranslationError("network");
}
