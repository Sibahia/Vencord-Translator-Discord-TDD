/*
 * Model catalog: derives the /models URL, sends the key only in the
 * Authorization header, filters non-chat models and caches successes in memory.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { ProviderSettings } from "@providers/index";
import {
    createModelCatalog,
    listProviderModels,
    modelsEndpoint,
    providerEndpoint
} from "@providers/models";
import type { FetchLike, FetchResponseLike } from "@providers/openaiCompatible";

function reply(options: { status?: number; body?: unknown; raw?: boolean; headers?: Record<string, string>; } = {}): FetchResponseLike {
    const status = options.status ?? 200;
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: name => options.headers?.[name.toLowerCase()] ?? null },
        json: async () => {
            if (options.raw) throw new SyntaxError("not json");
            return options.body;
        },
        text: async () => ""
    };
}

const groq: ProviderSettings = {
    provider: "groq",
    apiKey: "secret-key",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    model: "llama"
};

describe("models endpoint", () => {
    it("replaces chat/completions with models and strips query data", () => {
        expect(modelsEndpoint("https://api.groq.com/openai/v1/chat/completions"))
            .toBe("https://api.groq.com/openai/v1/models");
        expect(modelsEndpoint("https://openrouter.ai/api/v1/chat/completions/"))
            .toBe("https://openrouter.ai/api/v1/models");
        expect(modelsEndpoint("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions?key=leak"))
            .toBe("https://generativelanguage.googleapis.com/v1beta/openai/models");
    });

    it("supports base URLs and endpoints that already point at /models", () => {
        expect(modelsEndpoint("https://example.com/v1")).toBe("https://example.com/v1/models");
        expect(modelsEndpoint("https://example.com/v1/models")).toBe("https://example.com/v1/models");
        expect(modelsEndpoint("https://example.com/")).toBe("https://example.com/models");
    });

    it.each([
        "http://api.groq.com/openai/v1/chat/completions",
        "https://user:pass@api.groq.com/openai/v1/chat/completions",
        "not a url"
    ])("rejects %s", endpoint => {
        expect(() => modelsEndpoint(endpoint)).toThrow(/https/i);
    });

    it("resolves the configured endpoint without requiring a model", () => {
        expect(providerEndpoint({ provider: "custom", apiKey: "k", endpoint: "https://example.com/v1" }))
            .toBe("https://example.com/v1");
        expect(providerEndpoint(groq)).toBe("https://api.groq.com/openai/v1/chat/completions");
        expect(() => providerEndpoint({ provider: "custom", apiKey: "k" })).toThrow(/https/i);
    });
});

describe("listProviderModels", () => {
    it("sends GET with the key in the header only and filters non-chat models", async () => {
        const calls: Array<{ url: string; init: Parameters<FetchLike>[1]; }> = [];
        const fetch: FetchLike = async (url, init) => {
            calls.push({ url, init });
            return reply({
                body: {
                    data: [
                        { id: "llama-3.3-70b", context_window: 131072, max_completion_tokens: 8192 },
                        { id: "text-embedding-3-small", context_window: 8191 },
                        { id: "whisper-large-v3" },
                        { id: "llama-3.3-70b" },
                        { id: "openai/gpt-4o", context_length: 128000, top_provider: { max_completion_tokens: 4096 } },
                        { id: "tts-1" },
                        { id: 123 },
                        { id: "  " }
                    ]
                }
            });
        };

        const models = await listProviderModels(groq, { fetch });

        expect(calls).toHaveLength(1);
        expect(calls[0]!.url).toBe("https://api.groq.com/openai/v1/models");
        expect(calls[0]!.init.method).toBe("GET");
        expect(calls[0]!.init.headers.Authorization).toBe("Bearer secret-key");
        expect(calls[0]!.init.body).toBeUndefined();
        expect(calls[0]!.url).not.toContain("secret-key");

        expect(models).toEqual([
            { id: "llama-3.3-70b", contextWindow: 131072, maxOutputTokens: 8192 },
            { id: "openai/gpt-4o", contextWindow: 128000, maxOutputTokens: 4096 }
        ]);
    });

    it("supports a custom endpoint before a model is selected", async () => {
        const fetch: FetchLike = async () => reply({ body: { data: [{ id: "my-model" }] } });
        const models = await listProviderModels({
            provider: "custom",
            apiKey: "k",
            endpoint: "https://example.com/v1/chat/completions"
        }, { fetch });

        expect(models).toEqual([{ id: "my-model" }]);
    });

    it("requires an API key and a valid endpoint before any fetch", async () => {
        let calls = 0;
        const fetch: FetchLike = async () => {
            calls++;
            return reply({ body: { data: [] } });
        };

        await expect(listProviderModels({ ...groq, apiKey: " " }, { fetch }))
            .rejects.toMatchObject({ kind: "missing-key" });
        await expect(listProviderModels({ provider: "custom", apiKey: "k", endpoint: "http://x" }, { fetch }))
            .rejects.toMatchObject({ kind: "invalid-endpoint" });
        expect(calls).toBe(0);
    });

    it("maps HTTP and transport failures through the shared error taxonomy", async () => {
        const unauthorized: FetchLike = async () => reply({ status: 401 });
        const rateLimited: FetchLike = async () => reply({
            status: 429,
            headers: { "retry-after": "3" }
        });
        const network: FetchLike = async () => { throw new TypeError("fetch failed"); };

        await expect(listProviderModels(groq, { fetch: unauthorized }))
            .rejects.toMatchObject({ kind: "unauthorized", status: 401 });
        await expect(listProviderModels(groq, { fetch: rateLimited }))
            .rejects.toMatchObject({ kind: "rate-limit", retryAfterMs: 3000 });
        await expect(listProviderModels(groq, { fetch: network }))
            .rejects.toMatchObject({ kind: "network" });
    });

    it("rejects invalid payloads", async () => {
        const notJson: FetchLike = async () => reply({ raw: true });
        const noData: FetchLike = async () => reply({ body: { object: "list" } });
        const notArray: FetchLike = async () => reply({ body: { data: {} } });

        await expect(listProviderModels(groq, { fetch: notJson }))
            .rejects.toMatchObject({ kind: "bad-response" });
        await expect(listProviderModels(groq, { fetch: noData }))
            .rejects.toMatchObject({ kind: "bad-response" });
        await expect(listProviderModels(groq, { fetch: notArray }))
            .rejects.toMatchObject({ kind: "bad-response" });
    });
});

describe("model catalog cache", () => {
    it("caches a successful list and re-fetches when the API key changes", async () => {
        let calls = 0;
        const fetch: FetchLike = async () => {
            calls++;
            return reply({ body: { data: [{ id: "model-a" }] } });
        };
        const catalog = createModelCatalog({ fetch });

        const first = await catalog.list(groq);
        const second = await catalog.list({ ...groq });
        expect(second).toBe(first);
        expect(calls).toBe(1);

        expect(catalog.peek(groq)).toEqual([{ id: "model-a" }]);
        expect(catalog.peek({ ...groq, apiKey: "other-key" })).toBeUndefined();

        await catalog.list({ ...groq, apiKey: "other-key" });
        expect(calls).toBe(2);
    });

    it("returns undefined from peek before a list resolves or for invalid settings", () => {
        let release!: (value: { id: string; }[]) => void;
        const catalog = createModelCatalog({
            fetch: async () => reply({}),
            load: async () => await new Promise(resolve => { release = resolve; })
        });

        const pending = catalog.list(groq);
        expect(catalog.peek(groq)).toBeUndefined();
        release([{ id: "model-a" }]);
        void pending;
        expect(catalog.peek({ provider: "custom", apiKey: "k" })).toBeUndefined();
    });

    it("does not cache failures so the user can retry", async () => {
        let calls = 0;
        const fetch: FetchLike = async () => {
            calls++;
            if (calls === 1) return reply({ status: 500 });
            return reply({ body: { data: [{ id: "model-a" }] } });
        };
        const catalog = createModelCatalog({ fetch });

        await expect(catalog.list(groq)).rejects.toMatchObject({ kind: "server" });
        await expect(catalog.list(groq)).resolves.toEqual([{ id: "model-a" }]);
        expect(calls).toBe(2);
    });

    it("shares one in-flight list request for identical settings", async () => {
        let calls = 0;
        let release!: (value: { id: string; }[]) => void;
        const catalog = createModelCatalog({
            fetch: async () => reply({}),
            load: async () => {
                calls++;
                return await new Promise(resolve => { release = resolve; });
            }
        });

        const first = catalog.list(groq);
        const second = catalog.list(groq);
        await Promise.resolve();
        expect(calls).toBe(1);
        release([{ id: "model-a" }]);
        await expect(Promise.all([first, second])).resolves.toEqual([[{ id: "model-a" }], [{ id: "model-a" }]]);
    });
});

describe("model catalog wiring", () => {
    const root = join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate");
    const read = (path: string) => readFileSync(join(root, path), "utf8");

    it("adds the detector component to settings", () => {
        const settings = read("settings.tsx");
        const component = read(join("ui", "ModelCatalog.tsx"));

        expect(settings).toContain("component: ModelCatalog");
        expect(component).toContain("detectModels()");
        expect(component).toContain("settings.models.detect");
        expect(component).toContain("<Select");
        expect(component).toContain("credentialSettingKey(provider, \"model\")");
    });
});
