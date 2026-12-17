/*
 * Request scheduler: bounded FIFO concurrency and a single bounded retry path
 * for rate limits. Sleeping is injected, so these tests never wait on timers.
 */

import { describe, expect, it } from "vitest";

import { TranslationError } from "@core/errors";
import { createRequestScheduler } from "@core/scheduler";

const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));

describe("request scheduler", () => {
    it("never runs more than maxConcurrent tasks and starts queued work in order", async () => {
        const started: number[] = [];
        const gates: Array<() => void> = [];
        const scheduler = createRequestScheduler({ maxConcurrent: 2 });

        const task = (id: number) => () => new Promise<string>(resolve => {
            started.push(id);
            gates.push(() => resolve(`r${id}`));
        });

        const first = scheduler.schedule(task(1));
        const second = scheduler.schedule(task(2));
        const third = scheduler.schedule(task(3));

        await tick();
        expect(started).toEqual([1, 2]);

        gates[0]!();
        await tick();
        expect(started).toEqual([1, 2, 3]);

        gates[1]!();
        gates[2]!();
        await expect(Promise.all([first, second, third])).resolves.toEqual(["r1", "r2", "r3"]);
    });

    it("releases a slot when a task fails so the queue keeps moving", async () => {
        const scheduler = createRequestScheduler({ maxConcurrent: 1 });
        const failure = new TranslationError("unauthorized", { status: 401 });

        const failed = scheduler.schedule(async () => {
            await tick();
            throw failure;
        });
        const next = scheduler.schedule(async () => "ok");

        await expect(failed).rejects.toBe(failure);
        await expect(next).resolves.toBe("ok");
    });

    it("waits retryAfterMs and retries a 429 before succeeding", async () => {
        const delays: number[] = [];
        let calls = 0;
        const scheduler = createRequestScheduler({
            sleep: async ms => { delays.push(ms); }
        });

        const value = await scheduler.schedule(async () => {
            calls++;
            if (calls === 1) throw new TranslationError("rate-limit", { status: 429, retryAfterMs: 2000 });
            return "hola";
        });

        expect(value).toBe("hola");
        expect(calls).toBe(2);
        expect(delays).toEqual([2000]);
    });

    it("uses capped exponential backoff when Retry-After is missing", async () => {
        const delays: number[] = [];
        let calls = 0;
        const scheduler = createRequestScheduler({
            maxRetries: 2,
            retryBaseMs: 100,
            maxRetryDelayMs: 150,
            sleep: async ms => { delays.push(ms); }
        });

        await expect(scheduler.schedule(async () => {
            calls++;
            throw new TranslationError("rate-limit", { status: 429 });
        })).rejects.toMatchObject({ kind: "rate-limit" });

        expect(calls).toBe(3);
        expect(delays).toEqual([100, 150]);
    });

    it("does not sleep when Retry-After is zero and caps a long Retry-After", async () => {
        const zeroDelays: number[] = [];
        let zeroCalls = 0;
        const zero = createRequestScheduler({ sleep: async ms => { zeroDelays.push(ms); } });
        await zero.schedule(async () => {
            zeroCalls++;
            if (zeroCalls === 1) throw new TranslationError("rate-limit", { retryAfterMs: 0 });
            return "ok";
        });
        expect(zeroDelays).toEqual([]);

        const cappedDelays: number[] = [];
        const capped = createRequestScheduler({
            maxRetries: 1,
            maxRetryDelayMs: 1000,
            sleep: async ms => { cappedDelays.push(ms); }
        });
        await expect(capped.schedule(async () => {
            throw new TranslationError("rate-limit", { retryAfterMs: 60_000 });
        })).rejects.toMatchObject({ kind: "rate-limit" });
        expect(cappedDelays).toEqual([1000]);
    });

    it.each([
        ["server", new TranslationError("server", { status: 500 })],
        ["unauthorized", new TranslationError("unauthorized", { status: 401 })],
        ["timeout", new TranslationError("timeout")],
        ["unknown", new Error("boom")]
    ])("does not retry %s failures", async (_name, failure) => {
        let calls = 0;
        const delays: number[] = [];
        const scheduler = createRequestScheduler({ sleep: async ms => { delays.push(ms); } });

        await expect(scheduler.schedule(async () => {
            calls++;
            throw failure;
        })).rejects.toBe(failure);

        expect(calls).toBe(1);
        expect(delays).toEqual([]);
    });

    it("stops immediately when maxRetries is zero", async () => {
        let calls = 0;
        const scheduler = createRequestScheduler({ maxRetries: 0 });

        await expect(scheduler.schedule(async () => {
            calls++;
            throw new TranslationError("rate-limit", { retryAfterMs: 50 });
        })).rejects.toMatchObject({ kind: "rate-limit" });
        expect(calls).toBe(1);
    });

    it("treats non-finite or negative options as safe bounds", async () => {
        const scheduler = createRequestScheduler({
            maxConcurrent: Number.NaN,
            maxRetries: -2,
            retryBaseMs: Number.NaN,
            maxRetryDelayMs: -1
        });
        await expect(scheduler.schedule(async () => "ok")).resolves.toBe("ok");
    });
});
