/*
 * Outgoing safety: never send a partial translation when placeholders were
 * dropped, and never overwrite content edited while the request is in flight.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { t } from "@core/i18n";
import { applyOutgoingTranslation, resolveOutgoingTranslation } from "@core/outgoing";
import type { TranslationValue } from "@core/types";

const root = join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate");

function read(path: string): string {
    return readFileSync(join(root, path), "utf8");
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

const value = (patch: Partial<TranslationValue> = {}): TranslationValue => ({
    translation: "I",
    sourceLanguage: "Spanish",
    cached: false,
    ...patch
});

describe("resolveOutgoingTranslation", () => {
    it("returns the translation when no placeholders were reported missing", () => {
        expect(resolveOutgoingTranslation(value())).toBe("I");
        expect(resolveOutgoingTranslation(value({ missingPlaceholders: [] }))).toBe("I");
    });

    it("returns null when a placeholder was dropped", () => {
        expect(resolveOutgoingTranslation(value({ missingPlaceholders: ["<@1>"] }))).toBeNull();
    });
});

describe("applyOutgoingTranslation", () => {
    it("replaces the message content with the safe translation", async () => {
        const message = { content: "hola" };
        let received = "";

        const changed = await applyOutgoingTranslation(message, async text => {
            received = text;
            return "hello";
        });

        expect(received).toBe("hola");
        expect(changed).toBe(true);
        expect(message.content).toBe("hello");
    });

    it("keeps the original content when translation returns null", async () => {
        const message = { content: "hola <@1>" };

        await expect(applyOutgoingTranslation(message, async () => null)).resolves.toBe(false);
        expect(message.content).toBe("hola <@1>");
    });

    it("does not overwrite content edited while the translation was in flight", async () => {
        const pending = deferred<string | null>();
        const message = { content: "hola" };
        const applying = applyOutgoingTranslation(message, () => pending.promise);

        message.content = "hola editado";
        pending.resolve("hello");

        await expect(applying).resolves.toBe(false);
        expect(message.content).toBe("hola editado");
    });

    it("skips empty or whitespace-only content without calling the translator", async () => {
        let calls = 0;
        const translate = async () => {
            calls++;
            return "hello";
        };

        await expect(applyOutgoingTranslation({}, translate)).resolves.toBe(false);
        await expect(applyOutgoingTranslation({ content: "" }, translate)).resolves.toBe(false);
        await expect(applyOutgoingTranslation({ content: "   " }, translate)).resolves.toBe(false);
        expect(calls).toBe(0);
    });
});

describe("outgoing safety wiring", () => {
    it("blocks missing-placeholder translations and warns before keeping the original", () => {
        const utils = read("utils.ts");

        expect(utils).toContain("resolveOutgoingTranslation");
        expect(utils).toContain("toast.outgoingMissingPlaceholders");
        expect(utils).not.toContain("return value.translation;");
    });

    it("guards the pre-send overwrite with the edited-content check", () => {
        const index = read("index.tsx");

        expect(index).toContain("applyOutgoingTranslation");
        expect(index).toContain("translateOutgoing");
        expect(index).not.toContain("if (translated) message.content = translated;");
    });

    it("provides an EN/ES warning that the original message was kept", () => {
        expect(t("en", "toast.outgoingMissingPlaceholders")).toMatch(/original/i);
        expect(t("es", "toast.outgoingMissingPlaceholders")).toMatch(/original/i);
    });
});
