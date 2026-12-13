/*
 * SmartTranslate — provider registry and presets.
 * Presets are plain data; the endpoint and model stay user-editable.
 */

import { TranslationError } from "../core/errors";
import type { ChatCompletionClient } from "../core/types";
import {
    createOpenAiCompatibleClient,
    type FetchLike
} from "./openaiCompatible";

export type ProviderId = "groq" | "gemini" | "openrouter" | "custom";

export interface ProviderPreset {
    id: ProviderId;
    label: string;
    endpoint: string;
    model: string;
}

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
    groq: {
        id: "groq",
        label: "Groq",
        endpoint: "https://api.groq.com/openai/v1/chat/completions",
        model: "llama-3.3-70b-versatile"
    },
    gemini: {
        id: "gemini",
        label: "Google Gemini",
        endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        model: "gemini-2.5-flash"
    },
    openrouter: {
        id: "openrouter",
        label: "OpenRouter",
        endpoint: "https://openrouter.ai/api/v1/chat/completions",
        model: "openai/gpt-4o-mini"
    },
    custom: {
        id: "custom",
        label: "Custom (OpenAI-compatible)",
        endpoint: "",
        model: ""
    }
};

export interface ProviderSettings {
    provider: ProviderId;
    apiKey: string;
    /** Overrides the preset. Required for `custom`. */
    endpoint?: string;
    /** Overrides the preset. Required for `custom`. */
    model?: string;
    temperature?: number;
    maxTokens?: number;
}

export interface ResolvedProvider {
    endpoint: string;
    model: string;
    namespace: string;
}

export function resolveProvider(settings: ProviderSettings): ResolvedProvider {
    const preset = PROVIDER_PRESETS[settings.provider];
    if (!preset) throw new TranslationError("invalid-endpoint");

    const endpoint = (settings.endpoint ?? preset.endpoint).trim();
    const model = (settings.model ?? preset.model).trim();
    if (!endpoint || !model) throw new TranslationError("invalid-endpoint");

    return { endpoint, model, namespace: `${settings.provider}:${model}` };
}

export function createProvider(
    settings: ProviderSettings,
    deps: { fetch: FetchLike }
): { client: ChatCompletionClient; namespace: string } {
    const resolved = resolveProvider(settings);

    const client = createOpenAiCompatibleClient({
        endpoint: resolved.endpoint,
        model: resolved.model,
        apiKey: settings.apiKey,
        fetch: deps.fetch,
        temperature: settings.temperature,
        maxTokens: settings.maxTokens
    });

    return { client, namespace: resolved.namespace };
}

export { createOpenAiCompatibleClient } from "./openaiCompatible";
export type { FetchLike, FetchResponseLike } from "./openaiCompatible";
