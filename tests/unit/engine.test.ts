import { describe, expect, it } from "vitest";

import { createCache } from "@core/cache";
import { translate } from "@core/engine";
import { TranslationError, isTranslationError, toTranslationError } from "@core/errors";
import type { TranslationValue } from "@core/types";

const nonce = "fixed1";
const freshCache = () => createCache<TranslationValue>({ now: () => 0 });

function recorder(reply: (user: string) => string) {
    const calls: Array<{ system: string; user: string }> = [];
    return {
        calls,
        provider: async ({ system, user }: { system: string; user: string }) => {
            calls.push({ system, user });
            return reply(user);
        }
    };
}

function jsonReply(translation: string, sourceLanguage: string | null = "Spanish") {
    return JSON.stringify({ translation, sourceLanguage });
}

describe("engine", () => {
    it("sanitizes before the request and restores afterwards", async () => {
        const { calls, provider } = recorder(() => jsonReply("hola [[ST_fixed1_0]]"));
        const result = await translate(
            { provider, cache: freshCache(), createNonce: () => nonce },
            { text: "hello <@123>", targetLanguage: "es" }
        );

        expect(calls[0]?.user).toContain(`[[ST_${nonce}_0]]`);
        expect(calls[0]?.user).not.toContain("<@123>");
        expect(result.translation).toBe("hola <@123>");
        expect(result.sourceLanguage).toBe("Spanish");
        expect(result.cached).toBe(false);
    });

    it("asks for the human-readable language name", async () => {
        const { calls, provider } = recorder(() => jsonReply("hola"));
        await translate(
            { provider, cache: freshCache(), createNonce: () => nonce },
            { text: "hello", targetLanguage: "pt-BR" }
        );

        expect(calls[0]?.system).toContain("Portuguese");
    });

    it("serves a second identical request from the cache", async () => {
        const { calls, provider } = recorder(() => jsonReply("hola"));
        const deps = {
            provider,
            cache: freshCache(),
            createNonce: () => nonce
        };
        const input = { text: "hello", targetLanguage: "es", namespace: "groq:m" };

        await translate(deps, input);
        const second = await translate(deps, input);

        expect(calls).toHaveLength(1);
        expect(second.cached).toBe(true);
        expect(second.translation).toBe("hola");
    });

    it("does not share results across provider namespaces", async () => {
        const { calls, provider } = recorder(() => jsonReply("hola"));
        const deps = {
            provider,
            cache: freshCache(),
            createNonce: () => nonce
        };

        await translate(deps, { text: "hello", targetLanguage: "es", namespace: "a" });
        await translate(deps, { text: "hello", targetLanguage: "es", namespace: "b" });

        expect(calls).toHaveLength(2);
    });

    it("reports dropped placeholders and skips the cache", async () => {
        const { calls, provider } = recorder(() => jsonReply("hola"));
        const deps = {
            provider,
            cache: freshCache(),
            createNonce: () => nonce
        };
        const input = { text: "hello <@1>", targetLanguage: "es" };

        const result = await translate(deps, input);
        await translate(deps, input);

        expect(result.missingPlaceholders).toEqual(["<@1>"]);
        expect(calls).toHaveLength(2);
    });

    it("rejects empty and oversized messages", async () => {
        const { provider } = recorder(() => jsonReply("x"));
        const deps = { provider, cache: freshCache(), maxChars: 5 };

        await expect(translate(deps, { text: "   ", targetLanguage: "es" }))
            .rejects.toMatchObject({ kind: "bad-response" });
        await expect(translate(deps, { text: "abcdef", targetLanguage: "es" }))
            .rejects.toMatchObject({ kind: "too-long" });
    });

    it("propagates provider errors unchanged", async () => {
        const provider = async () => { throw new TranslationError("rate-limit", { retryAfterMs: 1000 }); };

        const error: unknown = await translate(
            { provider, cache: freshCache() },
            { text: "hello", targetLanguage: "es" }
        ).then(() => null, (reason: unknown) => reason);

        expect(isTranslationError(error)).toBe(true);
        if (!isTranslationError(error)) throw new Error("unreachable");
        expect(error.retryable).toBe(true);
        expect(error.retryAfterMs).toBe(1000);
    });
});

describe("errors", () => {
    it("marks transient kinds as retryable", () => {
        expect(new TranslationError("rate-limit").retryable).toBe(true);
        expect(new TranslationError("server").retryable).toBe(true);
        expect(new TranslationError("unauthorized").retryable).toBe(false);
        expect(new TranslationError("bad-response").retryable).toBe(false);
    });

    it("keeps user messages free of content", () => {
        const error = new TranslationError("unauthorized", { status: 401 });
        expect(error.message).not.toContain("Bearer");
        expect(error.status).toBe(401);
    });

    it("normalizes unknown throwables without echoing them", () => {
        const normalized = toTranslationError(new Error("secret prompt"));
        expect(isTranslationError(normalized)).toBe(true);
        expect(normalized.message).not.toContain("secret");
    });
});
