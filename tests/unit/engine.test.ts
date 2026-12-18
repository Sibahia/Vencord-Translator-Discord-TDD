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
            return { content: reply(user) };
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

    it("deduplicates identical concurrent requests into one provider call", async () => {
        let release!: (result: { content: string; }) => void;
        let calls = 0;
        const provider = async () => {
            calls++;
            return await new Promise<{ content: string; }>(resolve => { release = resolve; });
        };
        const deps = { provider, cache: freshCache(), createNonce: () => nonce };
        const input = { text: "hello", targetLanguage: "es", namespace: "groq:m" };

        const first = translate(deps, input);
        const second = translate(deps, input);
        expect(calls).toBe(1);

        release({ content: jsonReply("hola") });
        const [a, b] = await Promise.all([first, second]);
        expect(a.translation).toBe("hola");
        expect(b.translation).toBe("hola");
        expect(a).not.toBe(b);
        expect(a.cached).toBe(false);
        expect(b.cached).toBe(false);
        expect(calls).toBe(1);

        const third = await translate(deps, input);
        expect(third.cached).toBe(true);
        expect(calls).toBe(1);
    });

    it("clears the in-flight entry after a failure so retries make a new request", async () => {
        let calls = 0;
        let release!: (result: { content: string; }) => void;
        let fail!: (error: unknown) => void;
        const provider = async () => {
            calls++;
            if (calls === 1) {
                return await new Promise<{ content: string; }>((resolve, reject) => {
                    release = resolve;
                    fail = reject;
                });
            }
            return { content: jsonReply("hola") };
        };
        const deps = { provider, cache: freshCache(), createNonce: () => nonce };
        const input = { text: "hello", targetLanguage: "es" };

        const a = translate(deps, input);
        const b = translate(deps, input);
        fail(new TranslationError("server", { status: 500 }));
        await expect(a).rejects.toMatchObject({ kind: "server" });
        await expect(b).rejects.toMatchObject({ kind: "server" });
        expect(release).toBeTypeOf("function");

        await expect(translate(deps, input)).resolves.toMatchObject({ translation: "hola" });
        expect(calls).toBe(2);
    });

    it("does not share a request carrying an abort signal", async () => {
        let calls = 0;
        const provider = async () => {
            calls++;
            await Promise.resolve();
            return { content: jsonReply("hola") };
        };
        const deps = { provider, cache: freshCache(), createNonce: () => nonce };
        const signal = { aborted: false };

        await Promise.all([
            translate(deps, { text: "hello", targetLanguage: "es", signal }),
            translate(deps, { text: "hello", targetLanguage: "es", signal })
        ]);
        expect(calls).toBe(2);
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

    it("preserves exact line breaks and Markdown end to end", async () => {
        const text = "\n### Plan\n- uno\n  - dos\n\n**negrita** y _cursiva_\n";
        const { calls, provider } = recorder(() => jsonReply(text));
        const result = await translate(
            { provider, cache: freshCache(), createNonce: () => nonce },
            { text, targetLanguage: "es" }
        );

        expect(calls[0]?.user).toContain(text);
        expect(result.translation).toBe(text);
    });

    it("unwraps leaked request delimiters from a JSON translation", async () => {
        const wrapped = `<<<${nonce}\nComo no está en español\n${nonce}>>>`;
        const { calls, provider } = recorder(() => jsonReply(wrapped, "English"));
        const deps = {
            provider,
            cache: freshCache(),
            createNonce: () => nonce
        };
        const input = { text: "Sincw it's not on spanish", targetLanguage: "es" };

        const result = await translate(deps, input);
        const cached = await translate(deps, input);

        expect(result.translation).toBe("Como no está en español");
        expect(result.sourceLanguage).toBe("English");
        expect(cached.translation).toBe("Como no está en español");
        expect(cached.cached).toBe(true);
        expect(calls).toHaveLength(1);
    });

    it("unwraps leaked delimiters from a raw-text fallback", async () => {
        const wrapped = `<<<${nonce}\nhola\n${nonce}>>>`;
        const { provider } = recorder(() => wrapped);

        const result = await translate(
            { provider, cache: freshCache(), createNonce: () => nonce },
            { text: "hello", targetLanguage: "es" }
        );

        expect(result.translation).toBe("hola");
        expect(result.sourceLanguage).toBeNull();
    });

    it("restores placeholders inside a leaked delimiter pair", async () => {
        const wrapped = `<<<${nonce}\nhola [[ST_${nonce}_0]]\n${nonce}>>>`;
        const { provider } = recorder(() => jsonReply(wrapped, "English"));

        const result = await translate(
            { provider, cache: freshCache(), createNonce: () => nonce },
            { text: "hello <@1>", targetLanguage: "es" }
        );

        expect(result.translation).toBe("hola <@1>");
        expect(result.missingPlaceholders).toBeUndefined();
    });

    it("rejects embedded delimiter leaks and leaves the cache untouched", async () => {
        const leaked = `hola <<<${nonce}\nmundo`;
        const { calls, provider } = recorder(() => jsonReply(leaked));
        const deps = {
            provider,
            cache: freshCache(),
            createNonce: () => nonce
        };
        const input = { text: "hello", targetLanguage: "es" };

        await expect(translate(deps, input)).rejects.toMatchObject({ kind: "bad-response" });
        await expect(translate(deps, input)).rejects.toMatchObject({ kind: "bad-response" });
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

    it("reports provider usage once and never on cache hits", async () => {
        const usages: Array<{ inputTokens: number; outputTokens: number; totalTokens: number; }> = [];
        const provider = async () => ({
            content: jsonReply("hola"),
            usage: { inputTokens: 8, outputTokens: 2, totalTokens: 10 }
        });
        const deps = {
            provider,
            cache: freshCache(),
            createNonce: () => nonce,
            onUsage: (usage: { inputTokens: number; outputTokens: number; totalTokens: number; }) => {
                usages.push(usage);
            }
        };
        const input = { text: "hello", targetLanguage: "es" };

        await translate(deps, input);
        const cached = await translate(deps, input);

        expect(usages).toEqual([{ inputTokens: 8, outputTokens: 2, totalTokens: 10 }]);
        expect(cached.cached).toBe(true);
    });

    it("reports usage once for deduplicated concurrent calls", async () => {
        let release!: (result: { content: string; usage: { inputTokens: number; outputTokens: number; totalTokens: number; }; }) => void;
        let calls = 0;
        const provider = async () => {
            calls++;
            return await new Promise<{ content: string; usage: { inputTokens: number; outputTokens: number; totalTokens: number; }; }>(
                resolve => { release = resolve; }
            );
        };
        let usageCalls = 0;
        const deps = {
            provider,
            cache: freshCache(),
            createNonce: () => nonce,
            onUsage: () => { usageCalls++; }
        };
        const input = { text: "hello", targetLanguage: "es" };

        const first = translate(deps, input);
        const second = translate(deps, input);
        release({
            content: jsonReply("hola"),
            usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }
        });
        await Promise.all([first, second]);

        expect(calls).toBe(1);
        expect(usageCalls).toBe(1);
    });

    it("routes the provider call through the injected scheduler", async () => {
        const { provider } = recorder(() => jsonReply("hola"));
        let scheduled = 0;
        const scheduler = {
            schedule: async <T>(task: () => Promise<T>): Promise<T> => {
                scheduled++;
                return await task();
            }
        };

        const result = await translate(
            { provider, cache: freshCache(), scheduler },
            { text: "hello", targetLanguage: "es" }
        );

        expect(result.translation).toBe("hola");
        expect(scheduled).toBe(1);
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
