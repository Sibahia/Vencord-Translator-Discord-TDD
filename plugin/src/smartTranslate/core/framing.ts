/*
 * SmartTranslate — response framing guard.
 * Pure TypeScript: no Vencord, React or DOM imports.
 *
 * The request wraps the target message in nonce-carrying delimiters. A model
 * may echo those delimiters into the translation; they must never reach the
 * UI, outgoing messages or the cache.
 */

import { TranslationError } from "./errors";

function stripOneNewline(text: string, side: "start" | "end"): string {
    if (side === "start") {
        if (text.startsWith("\r\n")) return text.slice(2);
        if (text.startsWith("\n")) return text.slice(1);
        return text;
    }
    if (text.endsWith("\r\n")) return text.slice(0, -2);
    if (text.endsWith("\n")) return text.slice(0, -1);
    return text;
}

/**
 * Removes one exact outer `<<<nonce` / `nonce>>>` pair and its separator
 * newlines. Any other delimiter occurrence, or an empty result, is rejected.
 */
export function stripResponseFraming(text: string, nonce: string): string {
    const open = `<<<${nonce}`;
    const close = `${nonce}>>>`;
    const hasOpen = text.includes(open);
    const hasClose = text.includes(close);

    if (!hasOpen && !hasClose) return text;
    if (!text.startsWith(open) || !text.endsWith(close)) {
        throw new TranslationError("bad-response");
    }

    let inner = text.slice(open.length, text.length - close.length);
    if (inner.includes(open) || inner.includes(close)) {
        throw new TranslationError("bad-response");
    }

    inner = stripOneNewline(stripOneNewline(inner, "start"), "end");
    if (inner.trim() === "") throw new TranslationError("bad-response");

    return inner;
}
