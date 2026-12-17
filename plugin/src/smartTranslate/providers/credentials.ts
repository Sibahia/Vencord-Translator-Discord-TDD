/*
 * SmartTranslate — per-provider credentials and legacy migration.
 * Pure TypeScript: no Vencord, React or DOM imports.
 *
 * Each provider keeps its own API key, endpoint override and model override in
 * flat settings keys (`groqApiKey`, `geminiEndpoint`, ...). The legacy global
 * `apiKey`, `endpoint` and `model` keys are migration sources only.
 */

import type { ProviderId, ProviderSettings } from "./index";

export const CREDENTIAL_FIELDS = ["apiKey", "endpoint", "model"] as const;

export type CredentialField = typeof CREDENTIAL_FIELDS[number];

/** Settings store shape these helpers need; extra keys are ignored. */
export interface CredentialStore {
    provider?: unknown;
    apiKey?: unknown;
    endpoint?: unknown;
    model?: unknown;
    [key: string]: unknown;
}

export type CredentialPatch = Record<string, string>;

function text(value: unknown): string {
    return typeof value === "string" ? value : "";
}

/** Flat settings key for a provider field: `(groq, apiKey) -> groqApiKey`. */
export function credentialSettingKey(provider: ProviderId | string, field: CredentialField): string {
    return `${provider}${field.charAt(0).toUpperCase()}${field.slice(1)}`;
}

/** Provider settings for the active provider, ignoring the legacy fields. */
export function activeProviderSettings(store: CredentialStore): ProviderSettings {
    const provider = store.provider as ProviderId;
    const read = (field: CredentialField) => text(store[credentialSettingKey(provider, field)]);

    return {
        provider,
        apiKey: read("apiKey"),
        endpoint: read("endpoint") || undefined,
        model: read("model") || undefined
    };
}

/**
 * Changes needed to move the legacy global credentials into the active
 * provider's keys and empty the legacy ones. Existing per-provider values win.
 * Returns `null` when there is nothing to migrate.
 */
export function legacyCredentialPatch(store: CredentialStore): CredentialPatch | null {
    const provider = store.provider as ProviderId;
    const patch: CredentialPatch = {};
    let found = false;

    for (const field of CREDENTIAL_FIELDS) {
        const legacy = text(store[field]);
        if (!legacy) continue;

        found = true;
        patch[field] = "";
        const target = credentialSettingKey(provider, field);
        if (!text(store[target])) patch[target] = legacy;
    }

    return found ? patch : null;
}

/** Applies the legacy migration in place; returns `true` when anything changed. */
export function migrateLegacyCredentials(store: CredentialStore): boolean {
    const patch = legacyCredentialPatch(store);
    if (!patch) return false;

    for (const [key, value] of Object.entries(patch)) store[key] = value;
    return true;
}
