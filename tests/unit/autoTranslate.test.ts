/*
 * Incoming auto-translation: eligibility guards, dismissals and UI wiring.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    clampHistoryLimit,
    createAttemptedStore,
    createDismissalStore,
    createIncomingTracker,
    HISTORY_LIMIT_OPTIONS,
    isOwnMessage,
    MAX_HISTORY_MESSAGES,
    selectHistoryBatch,
    shouldAutoTranslate,
    type AutoTranslateCheck
} from "@core/autoTranslate";

const root = join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate");

function read(path: string): string {
    return readFileSync(join(root, path), "utf8");
}

const base: AutoTranslateCheck = {
    enabled: true,
    hasApiKey: true,
    own: false,
    content: "hola",
    targetLanguage: "es",
    dismissed: false
};

describe("incoming auto-translation guards", () => {
    it("allows an enabled, configured incoming message with no state", () => {
        expect(shouldAutoTranslate(base)).toBe(true);
    });

    it.each([
        ["disabled", { enabled: false }],
        ["without an API key", { hasApiKey: false }],
        ["own message", { own: true }],
        ["empty content", { content: "   " }],
        ["empty target language", { targetLanguage: " " }],
        ["dismissed", { dismissed: true }]
    ] as const)("rejects %s", (_name, patch) => {
        expect(shouldAutoTranslate({ ...base, ...patch })).toBe(false);
    });

    it.each([
        { status: "loading", content: "hola", targetLanguage: "es" },
        { status: "error", content: "hola", targetLanguage: "es", kind: "rate-limit" },
        { status: "ready", content: "hola", targetLanguage: "es", value: { translation: "hi", sourceLanguage: "Spanish", cached: false } }
    ] as const)("does not auto-trigger over a $status state", state => {
        expect(shouldAutoTranslate({ ...base, state })).toBe(false);
    });

    it("rejects messages already attempted or not new after activation", () => {
        expect(shouldAutoTranslate({ ...base, attempted: true })).toBe(false);
        expect(shouldAutoTranslate({ ...base, incomingNew: false })).toBe(false);
        expect(shouldAutoTranslate({ ...base, attempted: false, incomingNew: true })).toBe(true);
    });

    it("identifies only the current user's own messages", () => {
        const message = { author: { id: "me" } };
        expect(isOwnMessage(message, "me")).toBe(true);
        expect(isOwnMessage(message, "other")).toBe(false);
        expect(isOwnMessage(message, undefined)).toBe(false);
        expect(isOwnMessage({}, "me")).toBe(false);
    });
});

describe("incoming tracker", () => {
    it("only treats messages newer than the observed channel baseline as new", () => {
        const tracker = createIncomingTracker();
        tracker.setEnabled(true);
        tracker.observeChannel("c1", [{ id: "100" }, { id: "200" }]);

        expect(tracker.isNewMessage({ id: "201", channel_id: "c1" })).toBe(true);
        expect(tracker.isNewMessage({ id: "200", channel_id: "c1" })).toBe(false);
        expect(tracker.isNewMessage({ id: "150", channel_id: "c1" })).toBe(false);
    });

    it("does not advance a channel baseline after it was observed", () => {
        const tracker = createIncomingTracker();
        tracker.setEnabled(true);
        tracker.observeChannel("c1", [{ id: "100" }]);
        tracker.observeChannel("c1", [{ id: "100" }, { id: "200" }]);

        expect(tracker.isNewMessage({ id: "200", channel_id: "c1" })).toBe(true);
    });

    it("uses zero as baseline for an empty observed channel", () => {
        const tracker = createIncomingTracker();
        tracker.setEnabled(true);
        tracker.observeChannel("empty", []);

        expect(tracker.isNewMessage({ id: "1", channel_id: "empty" })).toBe(true);
    });

    it("rejects unobserved channels, disabled tracking and invalid ids", () => {
        const tracker = createIncomingTracker();
        tracker.setEnabled(true);
        tracker.observeChannel("c1", [{ id: "100" }]);

        expect(tracker.isNewMessage({ id: "101", channel_id: "unknown" })).toBe(false);
        expect(tracker.isNewMessage({ id: "abc", channel_id: "c1" })).toBe(false);
        expect(tracker.isNewMessage({ id: "101" })).toBe(false);

        tracker.setEnabled(false);
        expect(tracker.isNewMessage({ id: "101", channel_id: "c1" })).toBe(false);
    });

    it("clears channel baselines when auto-translation is re-enabled", () => {
        const tracker = createIncomingTracker();
        tracker.setEnabled(true);
        tracker.observeChannel("c1", [{ id: "100" }]);
        expect(tracker.isNewMessage({ id: "101", channel_id: "c1" })).toBe(true);

        tracker.setEnabled(false);
        tracker.setEnabled(true);
        expect(tracker.isNewMessage({ id: "101", channel_id: "c1" })).toBe(false);
    });
});

describe("attempted message store", () => {
    it("remembers attempted messages by id", () => {
        const store = createAttemptedStore();
        expect(store.has("m1")).toBe(false);
        store.mark("m1");
        expect(store.has("m1")).toBe(true);
        expect(store.has("m2")).toBe(false);
    });
});

describe("history selection", () => {
    const messages = [
        { id: "1", author: { id: "other" }, content: "one" },
        { id: "2", author: { id: "other" }, content: "two" },
        { id: "3", author: { id: "other" }, content: "three" },
        { id: "4", author: { id: "other" }, content: "four" },
        { id: "5", author: { id: "other" }, content: "   " },
        { id: "6", author: { id: "me" }, content: "own" },
        { id: "7", author: { id: "other" }, content: "seven" }
    ];

    const options = {
        currentUserId: "me",
        targetLanguage: "es",
        getState: (id: string) => id === "4" ? { status: "ready" as const, content: "four", targetLanguage: "es", value: { translation: "cuatro", sourceLanguage: null, cached: false } } : undefined,
        isDismissed: (id: string) => id === "3",
        isAttempted: (id: string) => id === "2"
    };

    it("picks the latest eligible messages up to the limit in chronological order", () => {
        expect(selectHistoryBatch(messages, { ...options, limit: 2 }).map(message => message.id))
            .toEqual(["1", "7"]);
        expect(selectHistoryBatch(messages, { ...options, limit: 1 }).map(message => message.id))
            .toEqual(["7"]);
        expect(selectHistoryBatch(messages, { ...options, limit: 10 }).map(message => message.id))
            .toEqual(["1", "7"]);
    });

    it("returns nothing for a zero or invalid limit", () => {
        expect(selectHistoryBatch(messages, { ...options, limit: 0 })).toEqual([]);
        expect(selectHistoryBatch(messages, { ...options, limit: Number.NaN })).toEqual([]);
    });

    it("clamps the configured history limit", () => {
        expect(MAX_HISTORY_MESSAGES).toBe(20);
        expect(HISTORY_LIMIT_OPTIONS[0]).toBe(0);
        expect(HISTORY_LIMIT_OPTIONS.at(-1)).toBe(MAX_HISTORY_MESSAGES);
        expect(clampHistoryLimit(-5)).toBe(0);
        expect(clampHistoryLimit(999)).toBe(MAX_HISTORY_MESSAGES);
        expect(clampHistoryLimit(7.9)).toBe(7);
        expect(clampHistoryLimit(Number.NaN)).toBe(0);
    });
});

describe("dismissal store", () => {
    it("remembers a dismissal only for the same content and target language", () => {
        const store = createDismissalStore();
        store.dismiss("m1", "hola", "es");

        expect(store.isDismissed("m1", "hola", "es")).toBe(true);
        expect(store.isDismissed("m1", "hola!", "es")).toBe(false);
        expect(store.isDismissed("m1", "hola", "en")).toBe(false);
        expect(store.isDismissed("m2", "hola", "es")).toBe(false);
    });

    it("forgets a dismissal when the user translates explicitly", () => {
        const store = createDismissalStore();
        store.dismiss("m1", "hola", "es");
        store.forget("m1");
        expect(store.isDismissed("m1", "hola", "es")).toBe(false);
    });
});

describe("incoming auto-translation wiring", () => {
    it("uses dedicated settings and leaves outgoing auto-translation in settings", () => {
        const settings = read("settings.tsx");
        const plugin = read("index.tsx");

        expect(settings).toContain("autoTranslateIncoming:");
        expect(settings).toContain("incomingHistoryLimit:");
        expect(plugin).toContain("settings.store.autoTranslate");
        expect(plugin).not.toContain("settings.store.autoTranslateIncoming");
    });

    it("opens a modal from the chat bar button and a quick menu on right click", () => {
        const button = read(join("ui", "ChatBarButton.tsx"));

        expect(button).toContain("openAutoTranslateModal");
        expect(button).toContain("onContextMenu");
        expect(button).toContain("openAutoTranslateContextMenu");
        expect(button).toContain("autoTranslateIncoming");
        expect(button).not.toContain("settings.store.autoTranslateIncoming = !autoTranslateIncoming");
        expect(button).toContain("observeIncomingChannel");
    });

    it("exposes both auto-translations as checkable quick menu items", () => {
        const menu = read(join("ui", "AutoTranslateMenu.tsx"));

        expect(menu).toContain("MenuCheckboxItem");
        expect(menu).toContain("setAutoTranslateOutgoing");
        expect(menu).toContain("setAutoTranslateIncoming");
        expect(menu).toContain("openAutoTranslateModal");
        expect(menu).toContain("openContextMenu");
        expect(menu).toContain("closeContextMenu");
    });

    it("lets the modal save both toggles and the bounded history limit", () => {
        const modal = read(join("ui", "AutoTranslateModal.tsx"));

        expect(modal).toContain("<Modal");
        expect(modal).toContain("openModal");
        expect(modal).toContain("<Switch");
        expect(modal).toContain("saveAutoTranslatePreferences");
        expect(modal).toContain("incomingHistoryLimit");
        expect(modal).toContain("HISTORY_LIMIT_OPTIONS");
    });

    it("triggers auto-translation from the accessory without toast spam", () => {
        const accessory = read(join("ui", "TranslationAccessory.tsx"));

        expect(accessory).toContain("shouldAutoTranslate({");
        expect(accessory).toContain("void translateMessage(message, { silent: true })");
        expect(accessory).toContain("dismissTranslation");
        expect(accessory).toContain("UserStore.getCurrentUser()");
        expect(accessory).toContain("observeIncomingChannel");
        expect(accessory).toContain("isAutoTranslateAttempted");
        expect(accessory).toContain("incomingNew:");
    });
});
