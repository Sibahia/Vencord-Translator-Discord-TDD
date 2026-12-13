import { describe, expect, it } from "vitest";

import { createCache, hashKey } from "@core/cache";

describe("cache", () => {
    it("returns stored values and expires them", () => {
        let now = 0;
        const cache = createCache<string>({ ttlMs: 100, now: () => now });

        cache.set("k", "v");
        expect(cache.get("k")).toBe("v");

        now = 100;
        expect(cache.get("k")).toBeUndefined();
        expect(cache.size).toBe(0);
    });

    it("evicts the least recently used entry", () => {
        const cache = createCache<number>({ max: 2, now: () => 0 });

        cache.set("a", 1);
        cache.set("b", 2);
        expect(cache.get("a")).toBe(1);
        cache.set("c", 3);

        expect(cache.get("b")).toBeUndefined();
        expect(cache.get("a")).toBe(1);
        expect(cache.get("c")).toBe(3);
    });

    it("clears everything", () => {
        const cache = createCache<number>({ now: () => 0 });
        cache.set("a", 1);
        cache.clear();

        expect(cache.size).toBe(0);
        expect(cache.get("a")).toBeUndefined();
    });

    it("hashes deterministically and separates parts", () => {
        expect(hashKey(["a", "b"])).toBe(hashKey(["a", "b"]));
        expect(hashKey(["a", "b"])).not.toBe(hashKey(["ab", ""]));
        expect(hashKey(["hola"])).toMatch(/^[0-9a-f]{8}$/);
    });
});
