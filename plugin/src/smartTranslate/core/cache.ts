/*
 * SmartTranslate — in-memory LRU cache with TTL.
 * Keys are hashes, so message content never lives in the key.
 */

export interface Cache<V> {
    get(key: string): V | undefined;
    set(key: string, value: V): void;
    clear(): void;
    readonly size: number;
}

export interface CacheOptions {
    max?: number;
    ttlMs?: number;
    now?: () => number;
}

export const DEFAULT_CACHE_MAX = 200;
export const DEFAULT_CACHE_TTL_MS = 30 * 60 * 1000;

interface Entry<V> {
    value: V;
    expiresAt: number;
}

export function createCache<V>(options: CacheOptions = {}): Cache<V> {
    const max = Math.max(1, options.max ?? DEFAULT_CACHE_MAX);
    const ttlMs = Math.max(0, options.ttlMs ?? DEFAULT_CACHE_TTL_MS);
    const now = options.now ?? Date.now;
    const entries = new Map<string, Entry<V>>();

    return {
        get(key) {
            const entry = entries.get(key);
            if (!entry) return undefined;

            if (entry.expiresAt <= now()) {
                entries.delete(key);
                return undefined;
            }

            // Refresh recency.
            entries.delete(key);
            entries.set(key, entry);
            return entry.value;
        },

        set(key, value) {
            entries.delete(key);
            entries.set(key, { value, expiresAt: now() + ttlMs });

            while (entries.size > max) {
                const oldest = entries.keys().next();
                if (oldest.done) break;
                entries.delete(oldest.value);
            }
        },

        clear() {
            entries.clear();
        },

        get size() {
            return entries.size;
        }
    };
}

/** FNV-1a over the joined parts; stable and dependency-free. */
export function hashKey(parts: readonly string[]): string {
    const input = parts.join("\u0000");
    let hash = 0x811c9dc5;

    for (let index = 0; index < input.length; index++) {
        hash ^= input.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }

    return (hash >>> 0).toString(16).padStart(8, "0");
}
