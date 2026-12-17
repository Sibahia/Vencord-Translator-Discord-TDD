/*
 * SmartTranslate — local daily token accounting.
 * Pure TypeScript: stores only day + token counts, never message content.
 */

import type { TokenUsage } from "./types";

export interface DailyUsage {
    /** Local calendar day in YYYY-MM-DD form. */
    date: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
}

export interface UsageStore {
    usageDate?: unknown;
    usageInputTokens?: unknown;
    usageOutputTokens?: unknown;
    usageTotalTokens?: unknown;
    [key: string]: unknown;
}

function pad(value: number): string {
    return String(value).padStart(2, "0");
}

/** Local calendar day, so the counter resets at local midnight, not UTC midnight. */
export function localDateKey(now: Date): string {
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function count(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) && value > 0
        ? Math.trunc(value)
        : 0;
}

export function readDailyUsage(store: UsageStore, now: Date): DailyUsage {
    const date = localDateKey(now);
    if (store.usageDate !== date) {
        return { date, inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    }

    const inputTokens = count(store.usageInputTokens);
    const outputTokens = count(store.usageOutputTokens);
    const storedTotal = count(store.usageTotalTokens);
    return {
        date,
        inputTokens,
        outputTokens,
        totalTokens: storedTotal || inputTokens + outputTokens
    };
}

function normalizeTokens(tokens: TokenUsage): DailyUsage {
    const inputTokens = count(tokens.inputTokens);
    const outputTokens = count(tokens.outputTokens);
    const totalTokens = count(tokens.totalTokens) || inputTokens + outputTokens;
    return { date: "", inputTokens, outputTokens, totalTokens };
}

/** Adds usage to today's counter and writes the four flat settings keys in place. */
export function recordDailyUsage(store: UsageStore, tokens: TokenUsage, now: Date): DailyUsage {
    const current = readDailyUsage(store, now);
    const add = normalizeTokens(tokens);
    const next: DailyUsage = {
        date: current.date,
        inputTokens: current.inputTokens + add.inputTokens,
        outputTokens: current.outputTokens + add.outputTokens,
        totalTokens: current.totalTokens + add.totalTokens
    };

    store.usageDate = next.date;
    store.usageInputTokens = next.inputTokens;
    store.usageOutputTokens = next.outputTokens;
    store.usageTotalTokens = next.totalTokens;
    return next;
}
