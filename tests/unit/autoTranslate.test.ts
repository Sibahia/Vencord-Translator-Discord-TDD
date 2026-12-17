/*
 * Incoming auto-translation: eligibility guards, dismissals and UI wiring.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    createDismissalStore,
    isOwnMessage,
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

    it("identifies only the current user's own messages", () => {
        const message = { author: { id: "me" } };
        expect(isOwnMessage(message, "me")).toBe(true);
        expect(isOwnMessage(message, "other")).toBe(false);
        expect(isOwnMessage(message, undefined)).toBe(false);
        expect(isOwnMessage({}, "me")).toBe(false);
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
    it("uses a dedicated setting and leaves outgoing auto-translation in settings", () => {
        const settings = read("settings.tsx");
        const plugin = read("index.tsx");

        expect(settings).toContain("autoTranslateIncoming:");
        expect(plugin).toContain("settings.store.autoTranslate");
        expect(plugin).not.toContain("settings.store.autoTranslateIncoming");
    });

    it("makes the chat bar button toggle incoming auto-translation", () => {
        const button = read(join("ui", "ChatBarButton.tsx"));

        expect(button).toContain("settings.store.autoTranslateIncoming = !autoTranslateIncoming");
        expect(button).toContain("autoTranslateIncoming");
        expect(button).not.toContain("settings.store.autoTranslate =");
        expect(button).toContain("targetLanguage");
    });

    it("triggers auto-translation from the accessory without toast spam", () => {
        const accessory = read(join("ui", "TranslationAccessory.tsx"));

        expect(accessory).toContain("shouldAutoTranslate({");
        expect(accessory).toContain("void translateMessage(message, { silent: true })");
        expect(accessory).toContain("dismissTranslation");
        expect(accessory).toContain("UserStore.getCurrentUser()");
    });
});
