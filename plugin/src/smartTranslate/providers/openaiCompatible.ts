/*
 * SmartTranslate — OpenAI-compatible chat completion adapter.
 * `fetch` and the endpoint are injected; nothing here touches Vencord or the DOM.
 */

import { TranslationError } from "../core/errors";
import type {
    AbortSignalLike,
    ChatCompletionClient,
    ChatCompletionResult,
    TokenUsage
} from "../core/types";

export interface FetchResponseLike {
    ok: boolean;
    status: number;
    headers: { get(name: string): string | null };
    text(): Promise<string>;
    json(): Promise<unknown>;
}

export type FetchLike = (
    url: string,
    init: {
        method: string;
        headers: Record<string, string>;
        body?: string;
        signal?: AbortSignalLike;
    }
) => Promise<FetchResponseLike>;

export interface ProviderConfig {
    endpoint: string;
    apiKey: string;
    model: string;
    fetch: FetchLike;
    temperature?: number;
    maxTokens?: number;
}

export interface ChatCompletionRequest {
    system: string;
    user: string;
    signal?: AbortSignalLike;
}

export const MIN_MAX_TOKENS = 256;
export const DEFAULT_MAX_TOKENS = 1_024;

/**
 * Output budget derived from the request size instead of a fixed 1024 tokens:
 * short chat messages reserve a quarter of the old ceiling, while long messages
 * keep the full ceiling. About two characters per output token leaves headroom
 * for JSON wrapping and expansions.
 */
export function adaptiveMaxTokens(system: string, user: string): number {
    const estimated = Math.ceil((system.length + user.length) / 2);
    return Math.max(MIN_MAX_TOKENS, Math.min(DEFAULT_MAX_TOKENS, estimated));
}

function assertEndpoint(endpoint: string): void {
    let url: URL;
    try {
        url = new URL(endpoint);
    } catch {
        throw new TranslationError("invalid-endpoint");
    }
    if (url.protocol !== "https:") throw new TranslationError("invalid-endpoint");
    if (url.username || url.password) throw new TranslationError("invalid-endpoint");
}

function retryAfterMs(response: FetchResponseLike): number | undefined {
    const header = response.headers.get("retry-after");
    if (!header) return undefined;
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds, 300) * 1000;
    const date = Date.parse(header);
    return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

export function statusToError(response: FetchResponseLike): TranslationError {
    const status = response.status;
    if (status === 401 || status === 403) return new TranslationError("unauthorized", { status });
    if (status === 429) {
        return new TranslationError("rate-limit", {
            status,
            retryAfterMs: retryAfterMs(response)
        });
    }
    if (status >= 500) return new TranslationError("server", { status });
    return new TranslationError("bad-response", { status });
}

export function networkError(error: unknown, signal?: AbortSignalLike): TranslationError {
    const name = typeof error === "object" && error !== null && "name" in error
        ? String((error as { name?: unknown }).name)
        : "";

    if (name === "TimeoutError") return new TranslationError("timeout");
    if (name === "AbortError" || signal?.aborted) return new TranslationError("aborted");
    return new TranslationError("network");
}

function tokenCount(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value) && value >= 0
        ? Math.trunc(value)
        : undefined;
}

function extractUsage(payload: unknown): TokenUsage | undefined {
    if (typeof payload !== "object" || payload === null) return undefined;
    const usage = (payload as { usage?: unknown }).usage;
    if (typeof usage !== "object" || usage === null) return undefined;

    const raw = usage as Record<string, unknown>;
    const input = tokenCount(raw.prompt_tokens) ?? tokenCount(raw.input_tokens);
    const output = tokenCount(raw.completion_tokens) ?? tokenCount(raw.output_tokens);
    const total = tokenCount(raw.total_tokens);
    if (input === undefined && output === undefined && total === undefined) return undefined;

    const inputTokens = input ?? 0;
    const outputTokens = output ?? 0;
    return {
        inputTokens,
        outputTokens,
        totalTokens: total ?? inputTokens + outputTokens
    };
}

function extractCompletion(payload: unknown): ChatCompletionResult {
    if (typeof payload !== "object" || payload === null) throw new TranslationError("bad-response");

    const choices = (payload as { choices?: unknown }).choices;
    if (!Array.isArray(choices) || choices.length === 0) throw new TranslationError("bad-response");

    const first = choices[0] as { message?: { content?: unknown } } | undefined;
    const content = first?.message?.content;
    if (typeof content !== "string" || content.trim() === "") {
        throw new TranslationError("bad-response");
    }

    const usage = extractUsage(payload);
    return usage ? { content, usage } : { content };
}

export function createOpenAiCompatibleClient(config: ProviderConfig): ChatCompletionClient {
    assertEndpoint(config.endpoint);
    if (config.apiKey.trim() === "") throw new TranslationError("missing-key");
    if (config.model.trim() === "") throw new TranslationError("invalid-endpoint");

    const body = {
        model: config.model,
        temperature: config.temperature ?? 0.15,
        max_tokens: config.maxTokens ?? MIN_MAX_TOKENS,
        messages: [] as Array<{ role: string; content: string }>
    };

    return async request => {
        body.max_tokens = config.maxTokens ?? adaptiveMaxTokens(request.system, request.user);
        body.messages = [
            { role: "system", content: request.system },
            { role: "user", content: request.user }
        ];

        let response: FetchResponseLike;
        try {
            response = await config.fetch(config.endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${config.apiKey}`
                },
                body: JSON.stringify(body),
                signal: request.signal
            });
        } catch (error) {
            throw networkError(error, request.signal);
        }

        if (!response.ok) throw statusToError(response);

        let payload: unknown;
        try {
            payload = await response.json();
        } catch {
            throw new TranslationError("bad-response", { status: response.status });
        }

        return extractCompletion(payload);
    };
}
