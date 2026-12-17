/*
 * SmartTranslate — provider model catalog.
 * Uses the OpenAI-compatible `GET /models` endpoint with the API key in the
 * Authorization header only; lists are cached in memory until credentials change.
 */

import { TranslationError } from "../core/errors";
import { PROVIDER_PRESETS, type ProviderSettings } from "./index";
import {
    networkError,
    statusToError,
    type FetchLike,
    type FetchResponseLike
} from "./openaiCompatible";

export interface ModelInfo {
    id: string;
    contextWindow?: number;
    maxOutputTokens?: number;
}

export interface ModelCatalog {
    list(settings: ProviderSettings): Promise<ModelInfo[]>;
    /** Returns the cached list without fetching, or `undefined` if none is cached. */
    peek(settings: ProviderSettings): ModelInfo[] | undefined;
}

export interface ModelLoadDeps {
    fetch: FetchLike;
}

const NON_CHAT_MODEL = /(embed|whisper|tts|speech|audio|moderation|guard|rerank|dall-e|image-gen)/i;

/** Resolves the configured endpoint even when no model has been chosen yet. */
export function providerEndpoint(settings: ProviderSettings): string {
    const preset = PROVIDER_PRESETS[settings.provider];
    if (!preset) throw new TranslationError("invalid-endpoint");

    const endpoint = (settings.endpoint ?? preset.endpoint).trim();
    if (!endpoint) throw new TranslationError("invalid-endpoint");
    return endpoint;
}

/** Derives the OpenAI-compatible `/models` URL from a chat completions endpoint. */
export function modelsEndpoint(endpoint: string): string {
    let url: URL;
    try {
        url = new URL(endpoint);
    } catch {
        throw new TranslationError("invalid-endpoint");
    }
    if (url.protocol !== "https:" || url.username || url.password) {
        throw new TranslationError("invalid-endpoint");
    }

    let path = url.pathname.replace(/\/+$/, "");
    if (path.endsWith("/chat/completions")) {
        path = `${path.slice(0, -"/chat/completions".length)}/models`;
    } else if (!path.endsWith("/models")) {
        path = `${path}/models`;
    }

    url.pathname = path;
    url.search = "";
    url.hash = "";
    return url.toString();
}

function positiveNumber(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value) && value > 0
        ? Math.trunc(value)
        : undefined;
}

function record(value: unknown): Record<string, unknown> | null {
    return typeof value === "object" && value !== null
        ? value as Record<string, unknown>
        : null;
}

function firstNumber(entry: Record<string, unknown>, keys: readonly string[]): number | undefined {
    for (const key of keys) {
        const value = positiveNumber(entry[key]);
        if (value !== undefined) return value;
    }
    return undefined;
}

function parseModel(value: unknown): ModelInfo | null {
    const entry = record(value);
    if (!entry || typeof entry.id !== "string") return null;

    const id = entry.id.trim();
    if (!id || NON_CHAT_MODEL.test(id)) return null;
    if (typeof entry.type === "string" && /embed|audio|image/i.test(entry.type)) return null;

    const topProvider = record(entry.top_provider);
    const info: ModelInfo = { id };
    const contextWindow = firstNumber(entry, [
        "context_window",
        "context_length",
        "max_context_length",
        "max_input_tokens"
    ]);
    if (contextWindow !== undefined) info.contextWindow = contextWindow;

    const maxOutputTokens = firstNumber(entry, [
        "max_output_tokens",
        "max_completion_tokens",
        "max_tokens"
    ]) ?? (topProvider
        ? firstNumber(topProvider, ["max_completion_tokens", "max_output_tokens"])
        : undefined);
    if (maxOutputTokens !== undefined) info.maxOutputTokens = maxOutputTokens;

    return info;
}

export async function listProviderModels(
    settings: ProviderSettings,
    deps: ModelLoadDeps
): Promise<ModelInfo[]> {
    const modelsUrl = modelsEndpoint(providerEndpoint(settings));
    if (settings.apiKey.trim() === "") throw new TranslationError("missing-key");

    let response: FetchResponseLike;
    try {
        response = await deps.fetch(modelsUrl, {
            method: "GET",
            headers: {
                Accept: "application/json",
                Authorization: `Bearer ${settings.apiKey}`
            }
        });
    } catch (error) {
        throw networkError(error);
    }

    if (!response.ok) throw statusToError(response);

    let payload: unknown;
    try {
        payload = await response.json();
    } catch {
        throw new TranslationError("bad-response", { status: response.status });
    }

    const data = record(payload)?.data;
    if (!Array.isArray(data)) throw new TranslationError("bad-response", { status: response.status });

    const seen = new Set<string>();
    const models: ModelInfo[] = [];
    for (const item of data) {
        const model = parseModel(item);
        if (!model || seen.has(model.id)) continue;
        seen.add(model.id);
        models.push(model);
    }

    return models.sort((a, b) => a.id.localeCompare(b.id));
}

/** Caches successful model lists in memory; failures are removed for the next try. */
export function createModelCatalog(deps: {
    fetch: FetchLike;
    load?: (settings: ProviderSettings, deps: ModelLoadDeps) => Promise<ModelInfo[]>;
}): ModelCatalog {
    const load = deps.load ?? listProviderModels;
    const entries = new Map<string, {
        apiKey: string;
        promise: Promise<ModelInfo[]>;
        resolved?: ModelInfo[];
    }>();

    function entryFor(settings: ProviderSettings) {
        const endpoint = providerEndpoint(settings);
        const key = `${settings.provider}\u0000${endpoint}`;
        const existing = entries.get(key);
        if (existing && existing.apiKey === settings.apiKey) return { key, existing };
        return { key, existing: undefined };
    }

    return {
        list(settings) {
            const { key, existing } = entryFor(settings);
            if (existing) return existing.promise;

            const entry: { apiKey: string; promise: Promise<ModelInfo[]>; resolved?: ModelInfo[]; } = {
                apiKey: settings.apiKey,
                promise: undefined as unknown as Promise<ModelInfo[]>
            };
            entry.promise = load(settings, { fetch: deps.fetch });
            entries.set(key, entry);
            entry.promise.then(
                value => { entry.resolved = value; },
                () => {
                    if (entries.get(key) === entry) entries.delete(key);
                }
            );
            return entry.promise;
        },
        peek(settings) {
            try {
                const { existing } = entryFor(settings);
                return existing?.resolved;
            } catch {
                return undefined;
            }
        }
    };
}
