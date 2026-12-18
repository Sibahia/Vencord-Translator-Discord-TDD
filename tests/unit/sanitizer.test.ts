import { describe, expect, it } from "vitest";

import { createNonce, createSafeNonce, isLossless, restore, sanitize } from "@core/sanitizer";

const NONCE = "abc123";

describe("sanitizer", () => {
    it("round-trips Discord syntax losslessly", () => {
        const text = [
            "mira <@123> y <@!42> <@&555> <#456> @everyone @here",
            "```js",
            "const url = 'https://example.com/x';",
            "```",
            "y `inline <@789>` con <:pepe:1234> y https://discord.gg/abc"
        ].join("\n");

        expect(isLossless(text, NONCE)).toBe(true);
    });

    it("protects @everyone and @here without touching emails or handles", () => {
        const { text, tokens } = sanitize("hola @everyone, avisa a @here y a foo@here.com", NONCE);

        expect(tokens).toEqual(["@everyone", "@here"]);
        expect(text).not.toContain("@everyone");
        expect(text).not.toContain("@here,");
        expect(text).toContain("foo@here.com");
    });

    it("never leaks the original tokens into the sanitized text", () => {
        const { text, tokens } = sanitize("<@42> https://example.com", NONCE);

        expect(tokens).toHaveLength(2);
        expect(text).toBe(`[[ST_${NONCE}_0]] [[ST_${NONCE}_1]]`);
    });

    it("protects fenced code that contains mentions and urls", () => {
        const { text, tokens } = sanitize("```\n<@1> https://example.com\n```", NONCE);

        expect(tokens).toHaveLength(1);
        expect(tokens[0]).toContain("https://example.com");
        expect(text).not.toContain("example.com");
    });

    it("retries until the nonce cannot collide with user text", () => {
        const text = "looks like [[ST_deadbeef_0]] already";
        const candidates = ["deadbeef", "cafe01"];
        let index = 0;
        const nonce = createSafeNonce(text, () => candidates[index++] ?? "cafe01");

        expect(nonce).toBe("cafe01");
        expect(isLossless(text, nonce)).toBe(true);
    });

    it("rejects a candidate that already appears anywhere in the text, including framing", () => {
        const text = "mentions <<<deadbeef lookalike";
        const candidates = ["deadbeef", "cafe01"];
        let index = 0;
        const nonce = createSafeNonce(text, () => candidates[index++] ?? "cafe01");

        expect(nonce).toBe("cafe01");
    });

    it("gives up when every candidate collides", () => {
        expect(() => createSafeNonce("[[ST_deadbeef_0]]", () => "deadbeef"))
            .toThrow(/unusable/i);
    });

    it("rejects a nonce with an invalid shape", () => {
        expect(() => sanitize("hola", "BAD NONCE")).toThrow(/unusable/i);
    });

    it("reports placeholders the model dropped", () => {
        const { tokens } = sanitize("<@1> y <@2>", NONCE);
        const result = restore(`hola [[ST_${NONCE}_0]]`, tokens, NONCE);

        expect(result.text).toContain("<@1>");
        expect(result.missing).toEqual(["<@2>"]);
        expect(result.unknown).toEqual([]);
    });

    it("reports token-shaped strings invented by the model", () => {
        const { tokens } = sanitize("hola", NONCE);
        const result = restore(`hola [[ST_${NONCE}_7]]`, tokens, NONCE);

        expect(result.unknown).toEqual([`[[ST_${NONCE}_7]]`]);
        expect(result.missing).toEqual([]);
    });

    it("is idempotent on plain text", () => {
        expect(sanitize("hola mundo", NONCE)).toEqual({ text: "hola mundo", tokens: [] });
    });

    it("produces a valid random nonce", () => {
        expect(createNonce()).toMatch(/^[a-z0-9]{4,32}$/);
    });
});
