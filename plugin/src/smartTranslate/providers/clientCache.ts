/*
 * SmartTranslate — provider client reuse.
 * Pure TypeScript: clients are recreated only when their active configuration changes.
 * The API key is compared in memory and never logged or used in a cache key.
 */

import type {
    ProviderId,
    ProviderSettings,
    ResolvedProvider
} from "./index";
import { createProvider, resolveProvider } from "./index";
import type { ChatCompletionClient } from "../core/types";
import type { FetchLike } from "./openaiCompatible";

export interface ProviderClient {
    client: ChatCompletionClient;
    namespace: string;
}

export type ProviderFactory = (
    settings: ProviderSettings,
    deps: { fetch: FetchLike; }
) => ProviderClient;

export interface ProviderClientCache {
    get(settings: ProviderSettings): ProviderClient;
}

interface Entry {
    settings: ProviderSettings;
    value: ProviderClient;
}

function sameSettings(a: ProviderSettings, b: ProviderSettings): boolean {
    return a.provider === b.provider
        && a.apiKey === b.apiKey
        && (a.endpoint ?? "") === (b.endpoint ?? "")
        && (a.model ?? "") === (b.model ?? "")
        && a.temperature === b.temperature
        && a.maxTokens === b.maxTokens;
}

function cacheKey(provider: ProviderId, resolved: ResolvedProvider): string {
    return `${provider}\u0000${resolved.endpoint}\u0000${resolved.model}`;
}

/**
 * Creates a small client cache keyed by the resolved provider endpoint/model.
 * Invalid settings still throw before any client is cached.
 */
export function createProviderClientCache(deps: {
    fetch: FetchLike;
    create?: ProviderFactory;
}): ProviderClientCache {
    const create = deps.create ?? createProvider;
    const entries = new Map<string, Entry>();

    return {
        get(settings) {
            const resolved = resolveProvider(settings);
            const key = cacheKey(settings.provider, resolved);
            const existing = entries.get(key);
            if (existing && sameSettings(existing.settings, settings)) return existing.value;

            const value = create(settings, { fetch: deps.fetch });
            entries.set(key, { settings: { ...settings }, value });
            return value;
        }
    };
}
