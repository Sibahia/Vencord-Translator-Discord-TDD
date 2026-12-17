/*
 * Provider client reuse: identical provider settings share one client closure;
 * changing any credential or model setting rebuilds it.
 */

import { describe, expect, it } from "vitest";

import { TranslationError } from "@core/errors";
import type { ChatCompletionClient } from "@core/types";
import { createProviderClientCache } from "@providers/clientCache";
import type { ProviderSettings } from "@providers/index";
import type { FetchLike } from "@providers/openaiCompatible";

const fetch: FetchLike = async () => {
    throw new Error("fetch must not run while building the cache");
};

function makeFactory() {
    const calls: ProviderSettings[] = [];
    return {
        calls,
        create: (settings: ProviderSettings): { client: ChatCompletionClient; namespace: string; } => {
            calls.push({ ...settings });
            const client: ChatCompletionClient = async () => ({ content: "ok" });
            return { client, namespace: `${settings.provider}:${settings.model ?? "default"}` };
        }
    };
}

const base: ProviderSettings = {
    provider: "groq",
    apiKey: "key-1",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    model: "llama"
};

describe("provider client cache", () => {
    it("reuses the same client while the settings do not change", () => {
        const { calls, create } = makeFactory();
        const cache = createProviderClientCache({ fetch, create });

        const first = cache.get(base);
        const second = cache.get({ ...base });

        expect(second).toBe(first);
        expect(calls).toHaveLength(1);
    });

    it("rebuilds the client when the key, model, endpoint or provider changes", () => {
        const { calls, create } = makeFactory();
        const cache = createProviderClientCache({ fetch, create });

        const first = cache.get(base);
        const changes: ProviderSettings[] = [
            { ...base, apiKey: "key-2" },
            { ...base, model: "other-model" },
            { ...base, endpoint: "https://example.com/v1/chat/completions" },
            { ...base, provider: "openrouter" }
        ];
        for (const settings of changes) {
            const next = cache.get(settings);
            expect(next).not.toBe(first);
            expect(cache.get(settings)).toBe(next);
        }
        expect(calls).toHaveLength(1 + changes.length);
    });

    it("keeps clients for different providers and invalidates only the changed one", () => {
        const { calls, create } = makeFactory();
        const cache = createProviderClientCache({ fetch, create });
        const openrouter: ProviderSettings = { ...base, provider: "openrouter" };

        const groq = cache.get(base);
        const other = cache.get(openrouter);
        expect(other).not.toBe(groq);
        expect(cache.get(base)).toBe(groq);
        expect(cache.get(openrouter)).toBe(other);
        expect(calls).toHaveLength(2);

        cache.get({ ...base, apiKey: "key-2" });
        expect(calls).toHaveLength(3);
        expect(cache.get(openrouter)).toBe(other);
    });

    it("propagates invalid settings without caching anything", () => {
        const { calls, create } = makeFactory();
        const cache = createProviderClientCache({ fetch, create });

        expect(() => cache.get({ provider: "custom", apiKey: "k" }))
            .toThrow(TranslationError);
        expect(calls).toHaveLength(0);
    });
});
