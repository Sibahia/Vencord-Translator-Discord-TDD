/*
 * Per-provider credentials: each provider keeps its own API key, endpoint
 * override and model override. Legacy single-provider fields are migrated once.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    activeProviderSettings,
    CREDENTIAL_FIELDS,
    credentialSettingKey,
    legacyCredentialPatch,
    migrateLegacyCredentials,
    type CredentialStore
} from "@providers/credentials";
import { createProvider, PROVIDER_PRESETS, resolveProvider, type ProviderId } from "@providers/index";
import type { FetchLike, FetchResponseLike } from "@providers/openaiCompatible";

function readPluginFile(name: string): string {
    return readFileSync(
        join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate", name),
        "utf8"
    );
}

describe("per-provider credentials", () => {
    it("builds flat settings keys per provider and field", () => {
        expect(credentialSettingKey("groq", "apiKey")).toBe("groqApiKey");
        expect(credentialSettingKey("gemini", "endpoint")).toBe("geminiEndpoint");
        expect(credentialSettingKey("openrouter", "model")).toBe("openrouterModel");
        expect(credentialSettingKey("custom", "apiKey")).toBe("customApiKey");
    });

    it("reads only the active provider's credentials", () => {
        const store: CredentialStore = {
            provider: "gemini",
            groqApiKey: "groq-key",
            groqEndpoint: "https://groq.example/v1",
            groqModel: "groq-model",
            geminiApiKey: "gemini-key",
            geminiEndpoint: "https://gemini.example/v1",
            geminiModel: "gemini-model",
            apiKey: "legacy-key",
            endpoint: "https://legacy.example/v1",
            model: "legacy-model"
        };

        expect(activeProviderSettings(store)).toEqual({
            provider: "gemini",
            apiKey: "gemini-key",
            endpoint: "https://gemini.example/v1",
            model: "gemini-model"
        });
    });

    it("restores each provider's saved values when switching providers", () => {
        const store: CredentialStore = {
            provider: "groq",
            groqApiKey: "groq-key",
            groqEndpoint: "",
            groqModel: "llama",
            geminiApiKey: "gemini-key",
            geminiEndpoint: "https://gemini.example/v1",
            geminiModel: ""
        };

        expect(activeProviderSettings(store)).toEqual({
            provider: "groq",
            apiKey: "groq-key",
            endpoint: undefined,
            model: "llama"
        });

        store.provider = "gemini";
        expect(activeProviderSettings(store)).toEqual({
            provider: "gemini",
            apiKey: "gemini-key",
            endpoint: "https://gemini.example/v1",
            model: undefined
        });

        store.provider = "groq";
        expect(activeProviderSettings(store)).toEqual({
            provider: "groq",
            apiKey: "groq-key",
            endpoint: undefined,
            model: "llama"
        });
    });

    it("starts a fresh provider on its preset defaults", () => {
        const settings = activeProviderSettings({ provider: "openrouter" });

        expect(settings).toEqual({
            provider: "openrouter",
            apiKey: "",
            endpoint: undefined,
            model: undefined
        });
        expect(resolveProvider(settings)).toEqual({
            endpoint: PROVIDER_PRESETS.openrouter.endpoint,
            model: PROVIDER_PRESETS.openrouter.model,
            namespace: `openrouter:${PROVIDER_PRESETS.openrouter.model}`
        });
    });

    it("migrates legacy credentials to the active provider and empties them", () => {
        const store: CredentialStore = {
            provider: "groq",
            apiKey: "legacy-key",
            endpoint: "https://legacy.example/v1",
            model: "legacy-model",
            groqApiKey: "",
            groqEndpoint: "",
            groqModel: ""
        };

        expect(migrateLegacyCredentials(store)).toBe(true);
        expect(store).toMatchObject({
            provider: "groq",
            groqApiKey: "legacy-key",
            groqEndpoint: "https://legacy.example/v1",
            groqModel: "legacy-model",
            apiKey: "",
            endpoint: "",
            model: ""
        });
        expect(activeProviderSettings(store)).toEqual({
            provider: "groq",
            apiKey: "legacy-key",
            endpoint: "https://legacy.example/v1",
            model: "legacy-model"
        });
    });

    it("migrates only the fields the legacy install actually had", () => {
        const store: CredentialStore = {
            provider: "custom",
            apiKey: "legacy-key",
            endpoint: "",
            model: ""
        };

        expect(legacyCredentialPatch(store)).toEqual({
            apiKey: "",
            customApiKey: "legacy-key"
        });
        migrateLegacyCredentials(store);
        expect(store.customApiKey).toBe("legacy-key");
        expect(store.customEndpoint).toBeUndefined();
        expect(store.customModel).toBeUndefined();
    });

    it("is idempotent and does nothing without legacy values", () => {
        expect(legacyCredentialPatch({ provider: "groq", groqApiKey: "saved" })).toBeNull();
        expect(migrateLegacyCredentials({ provider: "groq", groqApiKey: "saved" })).toBe(false);

        const store: CredentialStore = { provider: "groq", apiKey: "legacy-key" };
        expect(migrateLegacyCredentials(store)).toBe(true);

        const snapshot = { ...store };
        expect(legacyCredentialPatch(store)).toBeNull();
        expect(migrateLegacyCredentials(store)).toBe(false);
        expect(store).toEqual(snapshot);
    });

    it("does not overwrite stored per-provider values during migration", () => {
        const store: CredentialStore = {
            provider: "gemini",
            apiKey: "legacy-key",
            model: "legacy-model",
            geminiApiKey: "saved-key"
        };

        migrateLegacyCredentials(store);

        expect(store.geminiApiKey).toBe("saved-key");
        expect(store.geminiModel).toBe("legacy-model");
        expect(store.apiKey).toBe("");
        expect(store.model).toBe("");
    });

    it("uses the migrated key and preset model for requests", async () => {
        const store: CredentialStore = {
            provider: "groq",
            apiKey: "legacy-key",
            groqApiKey: ""
        };
        migrateLegacyCredentials(store);

        const calls: Array<{ url: string; init: Parameters<FetchLike>[1]; }> = [];
        const fetch: FetchLike = async (url, init) => {
            calls.push({ url, init });
            return {
                ok: true,
                status: 200,
                headers: { get: () => null },
                json: async () => ({ choices: [{ message: { content: "hola" } }] }),
                text: async () => ""
            } as FetchResponseLike;
        };

        const { client } = createProvider(activeProviderSettings(store), { fetch });
        await expect(client({ system: "system", user: "user" })).resolves.toMatchObject({ content: "hola" });

        expect(calls[0]?.url).toBe(PROVIDER_PRESETS.groq.endpoint);
        expect(calls[0]?.init.headers.Authorization).toBe("Bearer legacy-key");
        expect(JSON.parse(calls[0]?.init.body ?? "{}").model).toBe(PROVIDER_PRESETS.groq.model);
    });
});

describe("credential settings wiring", () => {
    it("defines storage keys for every provider and field", () => {
        const source = readPluginFile("settings.tsx");

        for (const provider of Object.keys(PROVIDER_PRESETS) as ProviderId[]) {
            for (const field of CREDENTIAL_FIELDS) {
                expect(source, `${provider}.${field}`).toContain(`${credentialSettingKey(provider, field)}:`);
            }
        }
    });

    it("renders one API key field bound to the active provider", () => {
        const source = readPluginFile("settings.tsx");

        expect(source).toContain("apiKeyField:");
        expect(source).toContain("component: ApiKeyFieldRow");
        expect(source).toContain('credentialSettingKey(provider, "apiKey")');
    });

    it("keeps the legacy fields hidden and runs the migration on plugin start", () => {
        const settingsSource = readPluginFile("settings.tsx");
        const pluginSource = readPluginFile("index.tsx");

        expect(settingsSource).toMatch(/apiKey:\s*hiddenCredentialSetting\("apiKey"\)/);
        expect(settingsSource).toMatch(/endpoint:\s*hiddenCredentialSetting\("endpoint"\)/);
        expect(settingsSource).toMatch(/model:\s*hiddenCredentialSetting\("model"\)/);
        expect(pluginSource).toMatch(/start\(\)\s*\{[^}]*migrateLegacyProviderSettings\(\)/s);
    });
});
