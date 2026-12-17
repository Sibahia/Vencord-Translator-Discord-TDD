/*
 * SmartTranslate — request scheduler.
 *
 * Bounded FIFO concurrency with a single retry path for rate limits (429).
 * Time and sleeping are injected so tests never wait on real timers.
 */

import { isTranslationError } from "./errors";

export const DEFAULT_MAX_CONCURRENT = 2;
export const DEFAULT_MAX_RETRIES = 2;
export const DEFAULT_RETRY_BASE_MS = 500;
export const DEFAULT_MAX_RETRY_DELAY_MS = 30_000;

export interface RequestSchedulerOptions {
    maxConcurrent?: number;
    maxRetries?: number;
    retryBaseMs?: number;
    maxRetryDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
}

export interface RequestScheduler {
    schedule<T>(task: () => Promise<T>): Promise<T>;
}

function defaultSleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function integer(value: number | undefined, fallback: number, minimum: number): number {
    if (value === undefined || !Number.isFinite(value)) return fallback;
    return Math.max(minimum, Math.trunc(value));
}

export function createRequestScheduler(options: RequestSchedulerOptions = {}): RequestScheduler {
    const maxConcurrent = integer(options.maxConcurrent, DEFAULT_MAX_CONCURRENT, 1);
    const maxRetries = integer(options.maxRetries, DEFAULT_MAX_RETRIES, 0);
    const retryBaseMs = integer(options.retryBaseMs, DEFAULT_RETRY_BASE_MS, 0);
    const maxRetryDelayMs = integer(options.maxRetryDelayMs, DEFAULT_MAX_RETRY_DELAY_MS, 0);
    const sleep = options.sleep ?? defaultSleep;

    let active = 0;
    const queue: Array<() => void> = [];

    function acquire(): Promise<void> {
        if (active < maxConcurrent) {
            active++;
            return Promise.resolve();
        }
        return new Promise(resolve => {
            queue.push(() => {
                active++;
                resolve();
            });
        });
    }

    function release(): void {
        active--;
        queue.shift()?.();
    }

    async function runLimited<T>(task: () => Promise<T>): Promise<T> {
        await acquire();
        try {
            return await task();
        } finally {
            release();
        }
    }

    function retryDelay(error: { retryAfterMs?: number; }, attempt: number): number {
        const header = error.retryAfterMs;
        const delay = typeof header === "number" && Number.isFinite(header) && header >= 0
            ? header
            : retryBaseMs * (2 ** attempt);
        return Math.min(delay, maxRetryDelayMs);
    }

    return {
        async schedule<T>(task: () => Promise<T>): Promise<T> {
            let attempt = 0;
            for (;;) {
                try {
                    return await runLimited(task);
                } catch (error) {
                    const rateLimited = isTranslationError(error) && error.kind === "rate-limit";
                    if (!rateLimited || attempt >= maxRetries) throw error;

                    const delay = retryDelay(error, attempt);
                    if (delay > 0) await sleep(delay);
                    attempt++;
                }
            }
        }
    };
}
