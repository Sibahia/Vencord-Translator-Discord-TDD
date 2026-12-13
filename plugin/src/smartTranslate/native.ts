/*
 * SmartTranslate — desktop request helper (Electron main process).
 * GPL-3.0-or-later.
 *
 * The renderer cannot send these requests itself: provider CORS and CSP rules
 * block it. This helper performs the request with the main process privileges,
 * so it validates the URL first and returns status, body and Retry-After only.
 */

import type { IpcMainInvokeEvent } from "electron";

export interface NativeRequest {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
}

export interface NativeResponse {
    status: number;
    body: string;
    retryAfter: string | null;
    /** Set when the request never produced an HTTP response. */
    error?: string;
}

const PRIVATE_HOST = /^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[::1?\])/i;
const MAX_TIMEOUT_MS = 60_000;

/** Only the headers the provider adapter reads are forwarded back. */
export async function request(_: IpcMainInvokeEvent, options: NativeRequest): Promise<NativeResponse> {
    let url: URL;
    try {
        url = new URL(options.url);
    } catch {
        return { status: 0, body: "", retryAfter: null, error: "TypeError" };
    }

    if (url.protocol !== "https:") {
        return { status: 0, body: "", retryAfter: null, error: "TypeError" };
    }
    if (url.username || url.password || PRIVATE_HOST.test(url.hostname)) {
        return { status: 0, body: "", retryAfter: null, error: "TypeError" };
    }

    const controller = new AbortController();
    const timeout = setTimeout(
        () => controller.abort(),
        Math.min(options.timeoutMs ?? 30_000, MAX_TIMEOUT_MS)
    );

    try {
        const response = await fetch(url, {
            method: options.method ?? "POST",
            headers: options.headers,
            body: options.body,
            signal: controller.signal,
            redirect: "error"
        });

        return {
            status: response.status,
            body: await response.text(),
            retryAfter: response.headers.get("retry-after")
        };
    } catch (error) {
        const name = error instanceof Error ? error.name : "TypeError";
        return { status: 0, body: "", retryAfter: null, error: name };
    } finally {
        clearTimeout(timeout);
    }
}
