import { describe, expect, it, vi } from "vitest";

import { createTranslationStore } from "../../plugin/src/smartTranslate/core/store";
import type { TranslationValue } from "../../plugin/src/smartTranslate/core/types";

const value: TranslationValue = { translation: "hola", sourceLanguage: "en", cached: false };

function setup() {
    const store = createTranslationStore();
    const listener = vi.fn();
    store.subscribe(listener);
    return { store, listener };
}

describe("translation store", () => {
    it("starts empty", () => {
        const store = createTranslationStore();
        expect(store.get("m1", "hello")).toBeUndefined();
    });

    it("moves from loading to ready for the same content", () => {
        const store = createTranslationStore();

        store.publish("m1", { status: "loading", content: "hello", targetLanguage: "es" });
        expect(store.get("m1", "hello")).toEqual({ status: "loading", content: "hello", targetLanguage: "es" });

        store.publish("m1", { status: "ready", content: "hello", targetLanguage: "es", value });
        expect(store.get("m1", "hello")).toEqual({ status: "ready", content: "hello", targetLanguage: "es", value });
    });

    it("hides an entry whose message content changed", () => {
        const store = createTranslationStore();
        store.publish("m1", { status: "ready", content: "hello", targetLanguage: "es", value });

        expect(store.get("m1", "hello there")).toBeUndefined();
        expect(store.get("m1", "hello")).toBeDefined();
    });

    it("hides an entry produced for another target language", () => {
        const store = createTranslationStore();
        store.publish("m1", { status: "ready", content: "hello", targetLanguage: "en", value });

        expect(store.get("m1", "hello", "en")).toBeDefined();
        expect(store.get("m1", "hello", "es")).toBeUndefined();
    });

    it("keeps entries per message id", () => {
        const store = createTranslationStore();
        store.publish("m1", { status: "loading", content: "one", targetLanguage: "es" });
        store.publish("m2", { status: "loading", content: "two", targetLanguage: "es" });

        expect(store.get("m1", "one")).toMatchObject({ content: "one" });
        expect(store.get("m2", "two")).toMatchObject({ content: "two" });
    });

    it("clears the entry and notifies listeners", () => {
        const { store, listener } = setup();
        store.publish("m1", { status: "loading", content: "hello", targetLanguage: "es" });
        listener.mockClear();

        store.publish("m1", null);

        expect(store.get("m1", "hello")).toBeUndefined();
        expect(listener).toHaveBeenCalledOnce();
    });

    it("notifies once per publish", () => {
        const { store, listener } = setup();

        store.publish("m1", { status: "loading", content: "hello", targetLanguage: "es" });

        expect(listener).toHaveBeenCalledOnce();

        store.publish("m1", { status: "error", content: "hello", targetLanguage: "es", kind: "network" });

        expect(listener).toHaveBeenCalledTimes(2);
    });

    it("stops notifying after unsubscribe", () => {
        const store = createTranslationStore();
        const listener = vi.fn();
        const unsubscribe = store.subscribe(listener);

        store.publish("m1", { status: "loading", content: "hello", targetLanguage: "es" });
        unsubscribe();
        store.publish("m1", { status: "loading", content: "hello", targetLanguage: "es" });

        expect(listener).toHaveBeenCalledOnce();
    });

    it("completes the current notification when a listener unsubscribes another", () => {
        const store = createTranslationStore();
        const second = vi.fn();
        const unsubscribeSecond = store.subscribe(second);

        store.subscribe(() => unsubscribeSecond());
        store.publish("m1", { status: "loading", content: "hello", targetLanguage: "es" });

        expect(second).toHaveBeenCalledOnce();

        store.publish("m1", { status: "loading", content: "hello", targetLanguage: "es" });
        expect(second).toHaveBeenCalledOnce();
    });
});
