/*
 * SmartTranslate — OpenAI-compatible chat completion adapter.
 * `fetch` and the endpoint are injected; nothing here touches Vencord or the DOM.
 */

import { TranslationError } from "../core/errors";
import type { AbortSignalLike, ChatCompletionClient } from "../core/types";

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
        body: string;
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

function statusToError(response: FetchResponseLike): TranslationError {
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

function networkError(error: unknown, signal?: AbortSignalLike): TranslationError {
    const name = typeof error === "object" && error !== null && "name" in error
        ? String((error as { name?: unknown }).name)
        : "";

    if (name === "TimeoutError") return new TranslationError("timeout");
    if (name === "AbortError" || signal?.aborted) return new TranslationError("aborted");
    return new TranslationError("network");
}

function extractContent(payload: unknown): string {
    if (typeof payload !== "object" || payload === null) throw new TranslationError("bad-response");

    const choices = (payload as { choices?: unknown }).choices;
    if (!Array.isArray(choices) || choices.length === 0) throw new TranslationError("bad-response");

    const first = choices[0] as { message?: { content?: unknown } } | undefined;
    const content = first?.message?.content;
    if (typeof content !== "string" || content.trim() === "") {
        throw new TranslationError("bad-response");
    }
    return content;
}

export function createOpenAiCompatibleClient(config: ProviderConfig): ChatCompletionClient {
    assertEndpoint(config.endpoint);
    if (config.apiKey.trim() === "") throw new TranslationError("missing-key");
    if (config.model.trim() === "") throw new TranslationError("invalid-endpoint");

    const body = {
        model: config.model,
        temperature: config.temperature ?? 0.15,
        max_tokens: config.maxTokens ?? 1_024,
        messages: [] as Array<{ role: string; content: string }>
    };

    return async request => {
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

        return extractContent(payload);
    };
}
