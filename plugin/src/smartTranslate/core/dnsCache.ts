/*
 * SmartTranslate — short-TTL cache for validated DNS address lists.
 * Pure TypeScript: no Node, Vencord, React or DOM imports.
 */

export interface DnsCache {
    get(hostname: string): readonly string[] | undefined;
    set(hostname: string, addresses: readonly string[]): void;
}

/** Short TTL: keeps the hot path fast without pinning stale DNS for long. */
export const DNS_CACHE_TTL_MS = 30_000;

export function createDnsCache(options: { ttlMs?: number; now?: () => number; } = {}): DnsCache {
    const ttlMs = Math.max(0, Math.trunc(options.ttlMs ?? DNS_CACHE_TTL_MS));
    const now = options.now ?? Date.now;
    const entries = new Map<string, { addresses: string[]; expiresAt: number; }>();

    return {
        get(hostname) {
            if (ttlMs === 0) return undefined;
            const entry = entries.get(hostname);
            if (!entry) return undefined;
            if (entry.expiresAt <= now()) {
                entries.delete(hostname);
                return undefined;
            }
            return [...entry.addresses];
        },
        set(hostname, addresses) {
            if (ttlMs === 0 || addresses.length === 0) return;
            entries.set(hostname, { addresses: [...addresses], expiresAt: now() + ttlMs });
        }
    };
}
