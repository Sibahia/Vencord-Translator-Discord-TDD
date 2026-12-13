import { describe, expect, it } from "vitest";

import {
    MAX_CONTEXT_CHARS,
    MAX_CONTEXT_MESSAGES,
    messageContent,
    selectContext
} from "@core/context";

const messages = [
    { id: "1", content: "hola", author: { username: "ana" } },
    { id: "2", content: "  que tal  ", author: { username: "luis" } },
    { id: "3", content: "", author: { username: "vacio" } },
    { id: "4", content: "objetivo", author: { username: "yo" } }
];

describe("context selection", () => {
    it("keeps the messages before the target, in order", () => {
        expect(selectContext(messages, "4")).toEqual([
            { author: "ana", content: "hola" },
            { author: "luis", content: "que tal" }
        ]);
    });

    it("drops empty content", () => {
        expect(selectContext(messages, "4").some(entry => entry.content === "")).toBe(false);
    });

    it("caps the number of entries at the most recent ones", () => {
        const many = Array.from({ length: 20 }, (_, index) => ({
            id: String(index),
            content: `m${index}`,
            author: { username: "u" }
        }));

        const result = selectContext(many, undefined, 3);

        expect(result.map(entry => entry.content)).toEqual(["m17", "m18", "m19"]);
        expect(result).toHaveLength(3);
    });

    it("clamps an invalid limit", () => {
        expect(selectContext(messages, "4", 0).length).toBeLessThanOrEqual(1);
        expect(selectContext(messages, "4", 99).length).toBeLessThanOrEqual(MAX_CONTEXT_MESSAGES);
    });

    it("truncates long entries", () => {
        const long = "x".repeat(MAX_CONTEXT_CHARS * 2);
        const [entry] = selectContext([{ id: "1", content: long }], undefined, 1);

        expect(entry?.content).toHaveLength(MAX_CONTEXT_CHARS);
    });

    it("prefers globalName and falls back to username", () => {
        const result = selectContext([
            { id: "1", content: "a", author: { username: "user", globalName: "Display" } },
            { id: "2", content: "b", author: null }
        ], undefined, 2);

        expect(result.map(entry => entry.author)).toEqual(["Display", "unknown"]);
    });

    it("reads snapshots and automod descriptions", () => {
        expect(messageContent({ messageSnapshots: [{ message: { content: "snap" } }] })).toBe("snap");
        expect(messageContent({
            embeds: [{ type: "auto_moderation_message", rawDescription: "automod" }]
        })).toBe("automod");
        expect(messageContent({})).toBe("");
    });

    it("falls back to the latest messages when the target is not found", () => {
        const result = selectContext(messages, "missing", 2);
        expect(result.map(entry => entry.content)).toEqual(["que tal", "objetivo"]);
    });
});
