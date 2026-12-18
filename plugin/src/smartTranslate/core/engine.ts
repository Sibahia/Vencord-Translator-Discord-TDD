/*
 * SmartTranslate — orchestration.
 *
 * sanitize → cache check → provider → parse → strip framing → restore → cache store.
 * Dependencies are injected: this module never imports Vencord, React or the DOM.
 */

import { createCache, hashKey, type Cache } from "./cache";
import { TranslationError } from "./errors";
import { stripResponseFraming } from "./framing";
import { languageName } from "./languages";
import { buildPrompt, parseResponse } from "./prompt";
import { createSafeNonce, restore, sanitize } from "./sanitizer";
import type { RequestScheduler } from "./scheduler";
import type {
    ChatCompletionClient,
    TokenUsage,
    TranslationValue
} from "./types";

export const DEFAULT_MAX_MESSAGE_CHARS = 4_000;

export interface EngineDeps {
    provider: ChatCompletionClient;
    cache?: Cache<TranslationValue>;
    /** Injected for deterministic tests. Must not collide with `text`. */
    createNonce?: (text: string) => string;
    maxChars?: number;
    /** Shared across translations so concurrency limits apply globally. */
    scheduler?: RequestScheduler;
    /** Called once per provider response that reports token usage, never on cache hits. */
    onUsage?: (usage: TokenUsage) => void;
}

export interface TranslateInput {
    text: string;
    targetLanguage: string;
    /** Provider and model, so a configuration change cannot reuse results. */
    namespace?: string;
    signal?: { readonly aborted: boolean };
}

export async function translate(
    deps: EngineDeps,
    input: TranslateInput
): Promise<TranslationValue> {
    const text = input.text;
    if (text.trim() === "") throw new TranslationError("bad-response");

    const maxChars = deps.maxChars ?? DEFAULT_MAX_MESSAGE_CHARS;
    if (text.length > maxChars) throw new TranslationError("too-long");

    const cache = deps.cache ?? defaultCache;
    const namespace = input.namespace ?? "default";
    const key = hashKey([namespace, input.targetLanguage, text]);

    const cached = cache.get(key);
    if (cached) return { ...cached, cached: true };

    const request = async (): Promise<TranslationValue> => {
        const nonce = (deps.createNonce ?? createSafeNonce)(text);
        const sanitized = sanitize(text, nonce);
        const prompt = buildPrompt({
            message: sanitized.text,
            targetLanguage: languageName(input.targetLanguage),
            nonce
        });

        const callProvider = () => deps.provider({
            system: prompt.system,
            user: prompt.user,
            signal: input.signal
        });
        const completion = deps.scheduler
            ? await deps.scheduler.schedule(callProvider)
            : await callProvider();

        if (completion.usage && deps.onUsage) deps.onUsage(completion.usage);

        const parsed = parseResponse(completion.content);
        const translation = stripResponseFraming(parsed.translation, nonce);
        const restored = restore(translation, sanitized.tokens, nonce);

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
    };

    // A caller-specific abort signal must not cancel another caller's shared request.
    if (input.signal) return copyValue(await request());

    const inFlight = inFlightFor(cache);
    const pending = inFlight.get(key) ?? request();
    inFlight.set(key, pending);

    try {
        return copyValue(await pending);
    } finally {
        if (inFlight.get(key) === pending) inFlight.delete(key);
    }
}

function copyValue(value: TranslationValue): TranslationValue {
    const copy = { ...value };
    if (value.missingPlaceholders) copy.missingPlaceholders = [...value.missingPlaceholders];
    return copy;
}

const inFlightByCache = new WeakMap<Cache<TranslationValue>, Map<string, Promise<TranslationValue>>>();

function inFlightFor(cache: Cache<TranslationValue>): Map<string, Promise<TranslationValue>> {
    let inFlight = inFlightByCache.get(cache);
    if (!inFlight) {
        inFlight = new Map();
        inFlightByCache.set(cache, inFlight);
    }
    return inFlight;
}

let defaultCache: Cache<TranslationValue> = createCache<TranslationValue>();

/** Test hook: replaces the module-level cache. Not used by production code. */
export function resetDefaultCache(cache: Cache<TranslationValue> = createCache()): void {
    defaultCache = cache;
}
