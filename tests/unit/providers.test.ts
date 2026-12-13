import { describe, expect, it } from "vitest";

import { createProvider, PROVIDER_PRESETS, resolveProvider } from "@providers/index";
import {
    createOpenAiCompatibleClient,
    type FetchLike,
    type FetchResponseLike
} from "@providers/openaiCompatible";

function reply(
    options: {
        status?: number;
        body?: unknown;
        text?: string;
        headers?: Record<string, string>;
        raw?: boolean;
    } = {}
): FetchResponseLike {
    const status = options.status ?? 200;
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: {
            get: name => options.headers?.[name.toLowerCase()] ?? null
        },
        json: async () => {
            if (options.raw) throw new SyntaxError("not json");
            return options.body;
        },
        text: async () => options.text ?? ""
    };
}

function client(fetch: FetchLike, overrides: { endpoint?: string; apiKey?: string; model?: string } = {}) {
    return createOpenAiCompatibleClient({
        endpoint: overrides.endpoint ?? "https://api.groq.com/openai/v1/chat/completions",
        apiKey: overrides.apiKey ?? "test-key",
        model: overrides.model ?? "llama-3.3-70b-versatile",
        fetch
    });
}

const request = { system: "system prompt", user: "user prompt" };

describe("openai-compatible provider", () => {
    it("sends the request and returns the message content", async () => {
        const calls: Array<{ url: string; init: Parameters<FetchLike>[1] }> = [];
        const fetch: FetchLike = async (url, init) => {
            calls.push({ url, init });
            return reply({ body: { choices: [{ message: { content: "hola" } }] } });
        };

        await expect(client(fetch)(request)).resolves.toBe("hola");

        const call = calls[0];
        expect(call?.url).toBe("https://api.groq.com/openai/v1/chat/completions");
        expect(call?.init.headers.Authorization).toBe("Bearer test-key");
        const body = JSON.parse(call?.init.body ?? "{}");
        expect(body.model).toBe("llama-3.3-70b-versatile");
        expect(body.messages).toEqual([
            { role: "system", content: "system prompt" },
            { role: "user", content: "user prompt" }
        ]);
    });

    it.each([
        [401, "unauthorized"],
        [403, "unauthorized"],
        [400, "bad-response"],
        [404, "bad-response"],
        [500, "server"],
        [503, "server"]
    ] as const)("maps status %i to %s", async (status, kind) => {
        const fetch: FetchLike = async () => reply({ status });

        await expect(client(fetch)(request)).rejects.toMatchObject({ kind, status });
    });

    it("maps 429 and retry-after seconds", async () => {
        const fetch: FetchLike = async () => reply({ status: 429, headers: { "retry-after": "2" } });

        await expect(client(fetch)(request)).rejects.toMatchObject({
            kind: "rate-limit",
            status: 429,
            retryAfterMs: 2000
        });
    });

    it("ignores an unparseable retry-after", async () => {
        const fetch: FetchLike = async () => reply({ status: 429, headers: { "retry-after": "soon" } });

        await expect(client(fetch)(request)).rejects.toMatchObject({
            kind: "rate-limit",
            retryAfterMs: undefined
        });
    });

    it("maps transport failures", async () => {
        const network: FetchLike = async () => { throw new TypeError("fetch failed"); };
        const aborted: FetchLike = async () => { throw Object.assign(new Error("x"), { name: "AbortError" }); };
        const timeout: FetchLike = async () => { throw Object.assign(new Error("x"), { name: "TimeoutError" }); };

        await expect(client(network)(request)).rejects.toMatchObject({ kind: "network" });
        await expect(client(aborted)(request)).rejects.toMatchObject({ kind: "aborted" });
        await expect(client(timeout)(request)).rejects.toMatchObject({ kind: "timeout" });
    });

    it("treats an already-aborted signal as cancellation", async () => {
        const fetch: FetchLike = async () => { throw new Error("closed"); };
        const aborted = { aborted: true };

        await expect(client(fetch)({ ...request, signal: aborted })).rejects.toMatchObject({
            kind: "aborted"
        });
    });

    it("rejects unusable payloads", async () => {
        const noChoices: FetchLike = async () => reply({ body: { choices: [] } });
        const emptyContent: FetchLike = async () => reply({ body: { choices: [{ message: { content: "  " } }] } });
        const notJson: FetchLike = async () => reply({ raw: true });

        await expect(client(noChoices)(request)).rejects.toMatchObject({ kind: "bad-response" });
        await expect(client(emptyContent)(request)).rejects.toMatchObject({ kind: "bad-response" });
        await expect(client(notJson)(request)).rejects.toMatchObject({ kind: "bad-response" });
    });

    it("validates the endpoint and credentials before any request", () => {
        const fetch: FetchLike = async () => reply({ body: {} });

        expect(() => client(fetch, { endpoint: "http://api.groq.com/x" })).toThrow(/https/i);
        expect(() => client(fetch, { endpoint: "https://user:pass@api.groq.com/x" })).toThrow(/https/i);
        expect(() => client(fetch, { endpoint: "not a url" })).toThrow(/https/i);
        expect(() => client(fetch, { apiKey: "  " })).toThrow(/API key/i);
        expect(() => client(fetch, { model: "" })).toThrow(/https/i);
    });
});

describe("provider presets", () => {
    it("are all https with a default model", () => {
        for (const [id, preset] of Object.entries(PROVIDER_PRESETS)) {
            if (id === "custom") continue;
            expect(preset.endpoint.startsWith("https://")).toBe(true);
            expect(preset.model).not.toBe("");
        }
    });

    it("lets settings override a preset", () => {
        expect(resolveProvider({
            provider: "groq",
            apiKey: "k",
            endpoint: "https://example.com/v1/chat/completions",
            model: "custom-model"
        })).toEqual({
            endpoint: "https://example.com/v1/chat/completions",
            model: "custom-model",
            namespace: "groq:custom-model"
        });
    });

    it("requires endpoint and model for custom providers", () => {
        expect(() => resolveProvider({ provider: "custom", apiKey: "k" }))
            .toThrow(/https/i);
    });

    it("returns a client and a cache namespace", () => {
        const fetch: FetchLike = async () => reply({ body: { choices: [{ message: { content: "x" } }] } });
        const { client: bound, namespace } = createProvider(
            { provider: "groq", apiKey: "k", model: "m" },
            { fetch }
        );

        expect(namespace).toBe("groq:m");
        expect(typeof bound).toBe("function");
    });
});
