/*
 * SmartTranslate — desktop request helper (Electron main process).
 * GPL-3.0-or-later.
 *
 * The renderer cannot send these requests itself: provider CORS and CSP rules
 * block it. This helper performs the request with the main process privileges,
 * so it validates the URL and every address it resolves to first, then returns
 * status, body and Retry-After only.
 */

import { lookup } from "node:dns/promises";

import { createDnsCache, type DnsCache } from "./core/dnsCache";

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

/** DNS override for tests; production resolves with `node:dns`. */
export interface NativeDeps {
    lookup?: (hostname: string) => Promise<string[]>;
    /** DNS cache override; defaults to the module cache. Pass `null` to disable. */
    dnsCache?: DnsCache | null;
}

const defaultDnsCache = createDnsCache();

const PRIVATE_HOST = /^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[::1?\]|\[?f[cd][0-9a-f]{2}:|\[?fe[89ab][0-9a-f]:)/i;
const MAX_TIMEOUT_MS = 60_000;

const REJECTED: NativeResponse = { status: 0, body: "", retryAfter: null, error: "TypeError" };

async function defaultLookup(hostname: string): Promise<string[]> {
    const results = await lookup(hostname, { all: true });
    return results.map(result => result.address);
}

/** True for loopback, private, link-local, CGNAT, multicast and reserved ranges. */
function isPrivateAddress(address: string): boolean {
    return address.includes(":") ? isPrivateIpv6(address) : isPrivateIpv4(address);
}

function isPrivateIpv4(value: string): boolean {
    const parts = value.split(".").map(Number);
    if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) {
        return true;
    }

    const [a, b] = parts as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    return a >= 224;
}

function isPrivateIpv6(value: string): boolean {
    let normalized: string;
    try {
        // WHATWG URL compresses and canonicalizes the address.
        normalized = new URL(`http://[${value.split("%")[0]}]`).hostname.slice(1, -1);
    } catch {
        return true;
    }

    if (normalized === "::" || normalized === "::1") return true;

    const mapped = normalized.match(/^::ffff:(.+)$/);
    if (mapped) {
        const rest = mapped[1]!;
        if (rest.includes(".")) return isPrivateIpv4(rest);

        const [high, low] = rest.split(":").map(part => parseInt(part, 16));
        if (high === undefined || low === undefined || Number.isNaN(high) || Number.isNaN(low)) {
            return true;
        }
        return isPrivateIpv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
    }

    const first = parseInt(normalized.split(":")[0] || "0", 16);
    if (Number.isNaN(first)) return true;
    if ((first & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
    if ((first & 0xffc0) === 0xfe80) return true; // link local fe80::/10
    return (first & 0xff00) === 0xff00; // multicast
}

/**
 * `_event` is the IPC event Vencord passes; it is typed `unknown` so this file
 * stays free of Electron imports and can be unit tested in Node.
 */
export async function request(
    _event: unknown,
    options: NativeRequest,
    deps: NativeDeps = {}
): Promise<NativeResponse> {
    let url: URL;
    try {
        url = new URL(options.url);
    } catch {
        return REJECTED;
    }

    if (url.protocol !== "https:") return REJECTED;
    if (url.username || url.password || PRIVATE_HOST.test(url.hostname)) return REJECTED;

    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    const cache = deps.dnsCache === undefined ? defaultDnsCache : deps.dnsCache;
    let addresses = cache?.get(hostname);
    if (!addresses) {
        let resolved: string[];
        try {
            resolved = await (deps.lookup ?? defaultLookup)(hostname);
        } catch {
            return REJECTED;
        }
        if (resolved.length === 0 || resolved.some(isPrivateAddress)) return REJECTED;
        addresses = resolved;
        cache?.set(hostname, resolved);
    }
    // Revalidate even on a cache hit: a custom cache must not bypass the address policy.
    if (addresses.length === 0 || addresses.some(isPrivateAddress)) return REJECTED;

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
