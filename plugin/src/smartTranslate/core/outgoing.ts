/*
 * SmartTranslate — outgoing translation safety.
 * Pure TypeScript: no Vencord, React or DOM imports.
 *
 * Outgoing auto-translation must not replace the user's message with a partial
 * translation when the model dropped a placeholder, and must not overwrite
 * content edited while the request was in flight.
 */

import type { TranslationValue } from "./types";

export interface OutgoingMessageLike {
    content?: string;
}

/** Returns the translation, or `null` when restoring placeholders lost original data. */
export function resolveOutgoingTranslation(value: TranslationValue): string | null {
    if (value.missingPlaceholders && value.missingPlaceholders.length > 0) return null;
    return value.translation;
}

/**
 * Captures the original content, awaits `translate` and only replaces
 * `message.content` when the translation is safe and the content is unchanged.
 */
export async function applyOutgoingTranslation(
    message: OutgoingMessageLike,
    translate: (text: string) => Promise<string | null>
): Promise<boolean> {
    const original = message.content;
    if (!original || !original.trim()) return false;

    const translated = await translate(original);
    if (translated === null) return false;
    if (message.content !== original) return false;

    message.content = translated;
    return true;
}
