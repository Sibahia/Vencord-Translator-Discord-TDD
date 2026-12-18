/*
 * SmartTranslate — placeholder sanitizer.
 *
 * Discord syntax (code, mentions, custom emoji, timestamps, URLs) is replaced by
 * opaque tokens before the request and restored afterwards. Tokens carry a
 * per-request nonce so user text cannot collide with them.
 */

import { TranslationError } from "./errors";

export interface SanitizeResult {
    text: string;
    tokens: string[];
}

export interface RestoreResult {
    text: string;
    /** Original values whose token the model dropped or altered. */
    missing: string[];
    /** Token-shaped strings invented by the model. */
    unknown: string[];
}

/** Extraction order matters: fenced code first so it is never partially matched. */
const PATTERNS: readonly RegExp[] = [
    /```[\s\S]*?```/g,
    /`[^`\n]+`/g,
    /<a?:[A-Za-z0-9_~]+:\d+>/g,
    /<(?:@[!&]?|#)\d+>/g,
    /<t:\d+(?::[tTdDfFR])?>/g,
    /https?:\/\/[^\s<>`]+/g,
    /(?<![\w@])@(?:everyone|here)\b/g
];

const NONCE_SHAPE = /^[a-z0-9]{4,32}$/;

interface CryptoLike {
    getRandomValues?(array: Uint8Array): Uint8Array;
}

export function createNonce(): string {
    const crypto = (globalThis as { crypto?: CryptoLike }).crypto;
    if (crypto?.getRandomValues) {
        const bytes = new Uint8Array(6);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    }
    return Math.random().toString(16).slice(2, 14);
}

/** Returns a nonce that cannot be confused with text already present in `text`. */
export function createSafeNonce(text: string, next: () => string = createNonce): string {
    for (let attempt = 0; attempt < 5; attempt++) {
        const nonce = next();
        if (NONCE_SHAPE.test(nonce) && !text.includes(`[[ST_${nonce}_`)) return nonce;
    }
    throw new TranslationError("bad-response");
}

export function sanitize(text: string, nonce: string): SanitizeResult {
    if (!NONCE_SHAPE.test(nonce)) {
        throw new TranslationError("bad-response");
    }

    const tokens: string[] = [];
    let output = text;

    for (const pattern of PATTERNS) {
        output = output.replace(pattern, match => {
            const token = `[[ST_${nonce}_${tokens.length}]]`;
            tokens.push(match);
            return token;
        });
    }

    return { text: output, tokens };
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function restore(text: string, tokens: string[], nonce: string): RestoreResult {
    const seen = new Set<number>();
    const unknown: string[] = [];
    const pattern = new RegExp(`\\[\\[ST_${escapeRegExp(nonce)}_(\\d+)\\]\\]`, "g");

    const restored = text.replace(pattern, (match, digits: string) => {
        const index = Number(digits);
        const value = tokens[index];
        if (value === undefined) {
            unknown.push(match);
            return match;
        }
        seen.add(index);
        return value;
    });

    const missing = tokens.filter((_, index) => !seen.has(index));
    return { text: restored, missing, unknown };
}

/** Round-trip check used by tests and by callers that need to validate a codec. */
export function isLossless(text: string, nonce: string): boolean {
    const { text: sanitized, tokens } = sanitize(text, nonce);
    const { text: back, missing, unknown } = restore(sanitized, tokens, nonce);
    return back === text && missing.length === 0 && unknown.length === 0;
}
