import { afterEach, describe, expect, it, vi } from "vitest";

import { request } from "../../plugin/src/smartTranslate/native";

function response(options: { status?: number; body?: string; retryAfter?: string | null; } = {}) {
    return {
        status: options.status ?? 200,
        text: async () => options.body ?? "{\"ok\":true}",
        headers: {
            get: (name: string) => name.toLowerCase() === "retry-after" ? options.retryAfter ?? null : null
        }
    } as unknown as Response;
}

function stubFetch(implementation: (input: URL, init: RequestInit) => Promise<Response>) {
    const mock = vi.fn(implementation);
    vi.stubGlobal("fetch", mock);
    return mock;
}

const supported = { url: "https://api.example.com/v1/chat/completions", body: "{}" };

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("native request helper", () => {
    it("returns status, body and Retry-After for a successful call", async () => {
        const mock = stubFetch(async () => response({ status: 200, body: "{\"a\":1}", retryAfter: "7" }));

        await expect(request(null, supported)).resolves.toEqual({
            status: 200,
            body: "{\"a\":1}",
            retryAfter: "7"
        });

        const [url, init] = mock.mock.calls[0]!;
        expect(url.toString()).toBe(supported.url);
        expect(init).toMatchObject({
            method: "POST",
            body: "{}",
            redirect: "error"
        });
        expect(init!.signal).toBeInstanceOf(AbortSignal);
    });

    it("forwards method and headers without rewriting them", async () => {
        const mock = stubFetch(async () => response());
        const headers = { Authorization: "Bearer redacted", "Content-Type": "application/json" };

        await request(null, { ...supported, method: "PUT", headers });

        expect(mock.mock.calls[0]![1]).toMatchObject({ method: "PUT", headers });
    });

    it.each([
        ["not a URL", "TypeError"],
        ["http://api.example.com/v1", "TypeError"],
        ["https://user:pw@api.example.com/v1", "TypeError"],
        ["https://localhost:11434/v1", "TypeError"],
        ["https://127.0.0.1/v1", "TypeError"],
        ["https://0.0.0.0/v1", "TypeError"],
        ["https://10.0.0.5/v1", "TypeError"],
        ["https://192.168.1.10/v1", "TypeError"],
        ["https://169.254.169.254/latest/meta-data", "TypeError"],
        ["https://172.16.0.1/v1", "TypeError"],
        ["https://172.31.255.255/v1", "TypeError"],
        ["https://[::1]/v1", "TypeError"],
        ["file:///etc/passwd", "TypeError"]
    ])("rejects %s before any network call", async (url, error) => {
        const mock = stubFetch(async () => response());

        await expect(request(null, { url })).resolves.toEqual({
            status: 0,
            body: "",
            retryAfter: null,
            error
        });
        expect(mock).not.toHaveBeenCalled();
    });

    it("allows public hosts that only look private", async () => {
        const mock = stubFetch(async () => response({ status: 204 }));

        await expect(request(null, { url: "https://172.32.0.1/v1" })).resolves.toMatchObject({ status: 204 });
        expect(mock).toHaveBeenCalledOnce();
    });

    it("maps transport failures to the error name without leaking details", async () => {
        stubFetch(async () => {
            const error = new Error("connect ECONNREFUSED https://api.example.com/v1 Bearer secret");
            error.name = "FetchError";
            throw error;
        });

        await expect(request(null, supported)).resolves.toEqual({
            status: 0,
            body: "",
            retryAfter: null,
            error: "FetchError"
        });
    });

    it("reports non-Error throws as TypeError", async () => {
        stubFetch(async () => {
            throw "boom";
        });

        await expect(request(null, supported)).resolves.toMatchObject({ error: "TypeError" });
    });

    it("uses a 30 second timeout by default", async () => {
        vi.useFakeTimers();
        const abortedAt = stubAbortableFetch();

        const promise = request(null, supported);

        await vi.advanceTimersByTimeAsync(29_999);
        expect(abortedAt()).toBeUndefined();
        await vi.advanceTimersByTimeAsync(1);

        await expect(promise).resolves.toMatchObject({ status: 0, error: "AbortError" });
        expect(abortedAt()).toBe(30_000);
    });

    it("caps a caller supplied timeout at 60 seconds", async () => {
        vi.useFakeTimers();
        const abortedAt = stubAbortableFetch();

        const promise = request(null, { ...supported, timeoutMs: 60 * 60_000 });

        await vi.advanceTimersByTimeAsync(59_999);
        expect(abortedAt()).toBeUndefined();
        await vi.advanceTimersByTimeAsync(1);

        await expect(promise).resolves.toMatchObject({ status: 0, error: "AbortError" });
        expect(abortedAt()).toBe(60_000);
    });

    it("honours a shorter timeout", async () => {
        vi.useFakeTimers();
        const abortedAt = stubAbortableFetch();

        const promise = request(null, { ...supported, timeoutMs: 1_000 });
        await vi.advanceTimersByTimeAsync(1_000);

        await expect(promise).resolves.toMatchObject({ status: 0, error: "AbortError" });
        expect(abortedAt()).toBe(1_000);
    });
});

/** Starts the fake-timer clock at 0 and records when the signal aborts. */
function stubAbortableFetch() {
    const started = Date.now();
    const observed: { at?: number; } = {};

    stubFetch((_url, init) => new Promise((_resolve, reject) => {
        init.signal!.addEventListener("abort", () => {
            observed.at = Date.now() - started;
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
        });
    }));

    return () => observed.at;
}
