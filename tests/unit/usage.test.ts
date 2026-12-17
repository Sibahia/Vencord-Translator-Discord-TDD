/*
 * Daily token accounting: local-day reset, additive totals and safe parsing of
 * persisted values. Only token counts are stored; never message content.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    localDateKey,
    readDailyUsage,
    recordDailyUsage,
    type UsageStore
} from "@core/usage";

const day1 = new Date(2026, 11, 17, 10, 30);
const day1Late = new Date(2026, 11, 17, 23, 59);
const day2 = new Date(2026, 11, 18, 0, 1);

describe("daily usage", () => {
    it("uses the local calendar day with zero padding", () => {
        expect(localDateKey(day1)).toBe("2026-12-17");
        expect(localDateKey(new Date(2026, 0, 5, 12))).toBe("2026-01-05");
        expect(localDateKey(day2)).toBe("2026-12-18");
    });

    it("starts at zero when there is no entry or the day changed", () => {
        expect(readDailyUsage({}, day1)).toEqual({
            date: "2026-12-17",
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0
        });
        expect(readDailyUsage({ usageDate: "2026-12-16", usageTotalTokens: 99 }, day1))
            .toEqual({ date: "2026-12-17", inputTokens: 0, outputTokens: 0, totalTokens: 0 });
    });

    it("reads clamped counters and falls back to the summed total", () => {
        expect(readDailyUsage({
            usageDate: "2026-12-17",
            usageInputTokens: 10,
            usageOutputTokens: 4,
            usageTotalTokens: 14
        }, day1)).toEqual({ date: "2026-12-17", inputTokens: 10, outputTokens: 4, totalTokens: 14 });

        expect(readDailyUsage({
            usageDate: "2026-12-17",
            usageInputTokens: 10,
            usageOutputTokens: 4,
            usageTotalTokens: 0
        }, day1).totalTokens).toBe(14);

        expect(readDailyUsage({
            usageDate: "2026-12-17",
            usageInputTokens: -5,
            usageOutputTokens: Number.NaN,
            usageTotalTokens: "bad"
        }, day1)).toEqual({ date: "2026-12-17", inputTokens: 0, outputTokens: 0, totalTokens: 0 });
    });

    it("adds usage to the same day and persists the four flat keys", () => {
        const store: UsageStore = {};
        expect(recordDailyUsage(store, { inputTokens: 10, outputTokens: 4, totalTokens: 14 }, day1))
            .toEqual({ date: "2026-12-17", inputTokens: 10, outputTokens: 4, totalTokens: 14 });
        expect(recordDailyUsage(store, { inputTokens: 5, outputTokens: 2, totalTokens: 7 }, day1Late))
            .toEqual({ date: "2026-12-17", inputTokens: 15, outputTokens: 6, totalTokens: 21 });
        expect(store).toEqual({
            usageDate: "2026-12-17",
            usageInputTokens: 15,
            usageOutputTokens: 6,
            usageTotalTokens: 21
        });
    });

    it("resets when the local day changes", () => {
        const store: UsageStore = {
            usageDate: "2026-12-17",
            usageInputTokens: 100,
            usageOutputTokens: 50,
            usageTotalTokens: 150
        };

        expect(recordDailyUsage(store, { inputTokens: 3, outputTokens: 1, totalTokens: 4 }, day2))
            .toEqual({ date: "2026-12-18", inputTokens: 3, outputTokens: 1, totalTokens: 4 });
        expect(store.usageTotalTokens).toBe(4);
    });

    it("derives the total when the provider omits it and ignores invalid counts", () => {
        const store: UsageStore = {};
        expect(recordDailyUsage(store, {
            inputTokens: 4,
            outputTokens: 3,
            totalTokens: Number.NaN
        }, day1).totalTokens).toBe(7);

        expect(recordDailyUsage(store, {
            inputTokens: -3,
            outputTokens: 2,
            totalTokens: 0
        }, day1)).toEqual({ date: "2026-12-17", inputTokens: 4, outputTokens: 5, totalTokens: 9 });
    });
});

describe("usage settings wiring", () => {
    const root = join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate");
    const read = (path: string) => readFileSync(join(root, path), "utf8");

    it("declares hidden persisted counters and the summary component", () => {
        const settings = read("settings.tsx");
        const summary = read(join("ui", "UsageSummary.tsx"));

        for (const key of ["usageDate", "usageInputTokens", "usageOutputTokens", "usageTotalTokens"]) {
            expect(settings).toContain(`${key}:`);
        }
        expect(settings).toContain("component: UsageSummary");
        expect(summary).toContain("readDailyUsage");
        expect(summary).toContain("cachedModels()");
        expect(summary).toContain("settings.usage.today");
        expect(summary).toContain("settings.usage.limits");
    });
});
