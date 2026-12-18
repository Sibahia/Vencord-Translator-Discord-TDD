import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { messageContent } from "@core/context";

const root = join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate");

function read(path: string): string {
    return readFileSync(join(root, path), "utf8");
}

describe("message content", () => {
    it("prefers message content", () => {
        expect(messageContent({ content: "hola" })).toBe("hola");
    });

    it("reads snapshots and automod descriptions", () => {
        expect(messageContent({ messageSnapshots: [{ message: { content: "snap" } }] })).toBe("snap");
        expect(messageContent({
            embeds: [{ type: "auto_moderation_message", rawDescription: "automod" }]
        })).toBe("automod");
        expect(messageContent({})).toBe("");
    });

    it("falls back to a snapshot when content is empty", () => {
        expect(messageContent({
            content: "",
            messageSnapshots: [{ message: { content: "snap" } }]
        })).toBe("snap");
    });

    it("does not expose or send prior channel context", () => {
        expect(read("settings.tsx")).not.toContain("includeContext");
        expect(read("settings.tsx")).not.toContain("contextMessages");
        expect(read("utils.ts")).not.toContain("selectContext");
        expect(read("core/i18n.ts")).not.toContain("settings.includeContext");
        expect(read("core/i18n.ts")).not.toContain("settings.contextMessages");
    });
});
