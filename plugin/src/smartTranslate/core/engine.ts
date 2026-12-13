/*
 * SmartTranslate — orchestration.
 *
 * sanitize → cache check → provider → parse → restore → cache store.
 * Dependencies are injected: this module never imports Vencord, React or the DOM.
 */

import { createCache, hashKey, type Cache } from "./cache";
import { TranslationError } from "./errors";
import { languageName } from "./languages";
import { buildPrompt, parseResponse } from "./prompt";
import { createSafeNonce, restore, sanitize } from "./sanitizer";
import type { ChatCompletionClient, ContextEntry, TranslationValue } from "./types";

export const DEFAULT_MAX_MESSAGE_CHARS = 4_000;

export interface EngineDeps {
    provider: ChatCompletionClient;
    cache?: Cache<TranslationValue>;
    /** Injected for deterministic tests. Must not collide with `text`. */
    createNonce?: (text: string) => string;
    maxChars?: number;
}

export interface TranslateInput {
    text: string;
    targetLanguage: string;
    context?: readonly ContextEntry[];
    /** Provider and model, so a configuration change cannot reuse results. */
    namespace?: string;
    signal?: { readonly aborted: boolean };
}

export async function translate(
    deps: EngineDeps,
    input: TranslateInput
): Promise<TranslationValue> {
    const text = input.text.trim();
    if (text === "") throw new TranslationError("bad-response");

    const maxChars = deps.maxChars ?? DEFAULT_MAX_MESSAGE_CHARS;
    if (text.length > maxChars) throw new TranslationError("too-long");

    const cache = deps.cache ?? defaultCache;
    const namespace = input.namespace ?? "default";
    const key = hashKey([namespace, input.targetLanguage, text]);

    const cached = cache.get(key);
    if (cached) return { ...cached, cached: true };

    const nonce = (deps.createNonce ?? createSafeNonce)(text);
    const sanitized = sanitize(text, nonce);
    const prompt = buildPrompt({
        context: input.context ?? [],
        message: sanitized.text,
        targetLanguage: languageName(input.targetLanguage),
        nonce
    });

    const raw = await deps.provider({
        system: prompt.system,
        user: prompt.user,
        signal: input.signal
    });

    const parsed = parseResponse(raw);
    const restored = restore(parsed.translation, sanitized.tokens, nonce);

    const value: TranslationValue = {
        translation: restored.text,
        sourceLanguage: parsed.sourceLanguage,
        cached: false
    };

    if (restored.missing.length > 0 || restored.unknown.length > 0) {
        value.missingPlaceholders = restored.missing;
        return value;
    }

    cache.set(key, value);
    return value;
}

let defaultCache: Cache<TranslationValue> = createCache<TranslationValue>();

/** Test hook: replaces the module-level cache. Not used by production code. */
export function resetDefaultCache(cache: Cache<TranslationValue> = createCache()): void {
    defaultCache = cache;
}
