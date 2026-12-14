import { afterEach, describe, expect, it, vi } from "vitest";

import { request, type NativeDeps, type NativeRequest } from "../../plugin/src/smartTranslate/native";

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
const publicLookup = async () => ["93.184.216.34"];

/** Every test resolves to a public address unless it injects its own lookup. */
function call(options: NativeRequest, deps: NativeDeps = { lookup: publicLookup }) {
    return request(null, options, deps);
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("native request helper", () => {
    it("returns status, body and Retry-After for a successful call", async () => {
        const mock = stubFetch(async () => response({ status: 200, body: "{\"a\":1}", retryAfter: "7" }));

        await expect(call(supported)).resolves.toEqual({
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

        await call({ ...supported, method: "PUT", headers });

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

        await expect(call({ url })).resolves.toEqual({
            status: 0,
            body: "",
            retryAfter: null,
            error
        });
        expect(mock).not.toHaveBeenCalled();
    });

    it("allows public hosts that only look private", async () => {
        const mock = stubFetch(async () => response({ status: 204 }));

        await expect(call({ url: "https://172.32.0.1/v1" })).resolves.toMatchObject({ status: 204 });
        expect(mock).toHaveBeenCalledOnce();
    });

    it("maps transport failures to the error name without leaking details", async () => {
        stubFetch(async () => {
            const error = new Error("connect ECONNREFUSED https://api.example.com/v1 Bearer secret");
            error.name = "FetchError";
            throw error;
        });

        await expect(call(supported)).resolves.toEqual({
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

        await expect(call(supported)).resolves.toMatchObject({ error: "TypeError" });
    });

    it("uses a 30 second timeout by default", async () => {
        vi.useFakeTimers();
        const abortedAt = stubAbortableFetch();

        const promise = call(supported);

        await vi.advanceTimersByTimeAsync(29_999);
        expect(abortedAt()).toBeUndefined();
        await vi.advanceTimersByTimeAsync(1);

        await expect(promise).resolves.toMatchObject({ status: 0, error: "AbortError" });
        expect(abortedAt()).toBe(30_000);
    });

    it("caps a caller supplied timeout at 60 seconds", async () => {
        vi.useFakeTimers();
        const abortedAt = stubAbortableFetch();

        const promise = call({ ...supported, timeoutMs: 60 * 60_000 });

        await vi.advanceTimersByTimeAsync(59_999);
        expect(abortedAt()).toBeUndefined();
        await vi.advanceTimersByTimeAsync(1);

        await expect(promise).resolves.toMatchObject({ status: 0, error: "AbortError" });
        expect(abortedAt()).toBe(60_000);
    });

    it("honours a shorter timeout", async () => {
        vi.useFakeTimers();
        const abortedAt = stubAbortableFetch();

        const promise = call({ ...supported, timeoutMs: 1_000 });
        await vi.advanceTimersByTimeAsync(1_000);

        await expect(promise).resolves.toMatchObject({ status: 0, error: "AbortError" });
        expect(abortedAt()).toBe(1_000);
    });
});

describe("resolved addresses", () => {
    it.each([
        ["93.184.216.34", false],
        ["8.8.8.8", false],
        ["172.32.0.1", false],
        ["0.0.0.0", true],
        ["10.1.2.3", true],
        ["100.64.0.1", true],
        ["127.0.0.1", true],
        ["169.254.169.254", true],
        ["172.16.0.1", true],
        ["192.168.0.1", true],
        ["198.18.0.1", true],
        ["224.0.0.1", true],
        ["::1", true],
        ["::", true],
        ["fc00::1", true],
        ["fd12:3456::1", true],
        ["fe80::1", true],
        ["::ffff:127.0.0.1", true],
        ["::ffff:7f00:1", true],
        ["2001:4860:4860::8888", false],
        ["not-an-address", true]
    ])("treats %s as private=%s", async (address, expected) => {
        const mock = stubFetch(async () => response({ status: 204 }));

        const result = await call(
            { url: "https://api.example.com/v1" },
            { lookup: async () => [address] }
        );

        if (expected) {
            expect(result).toMatchObject({ error: "TypeError" });
            expect(mock).not.toHaveBeenCalled();
        } else {
            expect(result).toMatchObject({ status: 204 });
            expect(mock).toHaveBeenCalledOnce();
        }
    });

    it("rejects a public hostname that resolves to a private address", async () => {
        const mock = stubFetch(async () => response());

        await expect(
            call({ url: "https://api.example.com/v1" }, { lookup: async () => ["10.0.0.5"] })
        ).resolves.toEqual({ status: 0, body: "", retryAfter: null, error: "TypeError" });
        expect(mock).not.toHaveBeenCalled();
    });

    it("rejects when any resolved address is private", async () => {
        const mock = stubFetch(async () => response());

        await expect(
            call({ url: "https://api.example.com/v1" }, { lookup: async () => ["93.184.216.34", "192.168.1.5"] })
        ).resolves.toMatchObject({ error: "TypeError" });
        expect(mock).not.toHaveBeenCalled();
    });

    it("rejects when resolution fails", async () => {
        const mock = stubFetch(async () => response());

        await expect(
            call({ url: "https://api.example.com/v1" }, {
                lookup: async () => {
                    throw new Error("ENOTFOUND");
                }
            })
        ).resolves.toMatchObject({ error: "TypeError" });
        expect(mock).not.toHaveBeenCalled();
    });

    it("rejects when resolution returns no address", async () => {
        const mock = stubFetch(async () => response());

        await expect(
            call({ url: "https://api.example.com/v1" }, { lookup: async () => [] })
        ).resolves.toMatchObject({ error: "TypeError" });
        expect(mock).not.toHaveBeenCalled();
    });

    it("resolves an IPv6 literal without brackets", async () => {
        const mock = stubFetch(async () => response({ status: 204 }));
        const seen: string[] = [];

        await expect(
            call({ url: "https://[2001:4860:4860::8888]/v1" }, {
                lookup: async hostname => {
                    seen.push(hostname);
                    return ["2001:4860:4860::8888"];
                }
            })
        ).resolves.toMatchObject({ status: 204 });
        expect(seen).toEqual(["2001:4860:4860::8888"]);
        expect(mock).toHaveBeenCalledOnce();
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
