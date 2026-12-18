/*
 * Response framing guard: the model must not leak the request's nonce
 * delimiters into the translated text.
 */

import { describe, expect, it } from "vitest";

import { TranslationError } from "@core/errors";
import { stripResponseFraming } from "@core/framing";

const NONCE = "fixed1";

describe("stripResponseFraming", () => {
    it("removes one exact outer delimiter pair and its separator newlines", () => {
        const raw = `<<<${NONCE}\nComo no está en español\n${NONCE}>>>`;

        expect(stripResponseFraming(raw, NONCE)).toBe("Como no está en español");
    });

    it("preserves meaningful leading and trailing line breaks and Markdown", () => {
        const raw = `<<<${NONCE}\n\n### Plan\n- uno\n\n${NONCE}>>>`;

        expect(stripResponseFraming(raw, NONCE)).toBe("\n### Plan\n- uno\n");
    });

    it("handles CRLF separators around the delimiter pair", () => {
        const raw = `<<<${NONCE}\r\nhola\r\n${NONCE}>>>`;

        expect(stripResponseFraming(raw, NONCE)).toBe("hola");
    });

    it("leaves plain text with generic angle brackets untouched", () => {
        expect(stripResponseFraming("hola <<< >>> mundo", NONCE)).toBe("hola <<< >>> mundo");
    });

    it("leaves non-delimiter occurrences of the nonce untouched", () => {
        const raw = `hola [[ST_${NONCE}_0]] mundo`;

        expect(stripResponseFraming(raw, NONCE)).toBe(raw);
    });

    it.each([
        ["only the opening delimiter", `<<<${NONCE}\nhola`],
        ["only the closing delimiter", `hola\n${NONCE}>>>`],
        ["an embedded opening delimiter", `hola <<<${NONCE}\nmundo`],
        ["an embedded closing delimiter", `hola\n${NONCE}>>> mundo`],
        ["duplicate opening delimiters", `<<<${NONCE}\n<<<${NONCE}\nhola\n${NONCE}>>>`],
        ["duplicate closing delimiters", `<<<${NONCE}\nhola\n${NONCE}>>>\n${NONCE}>>>`],
        ["extra text after the closing delimiter", `<<<${NONCE}\nhola\n${NONCE}>>> extra`],
        ["only delimiters with whitespace", `<<<${NONCE}\n   \n${NONCE}>>>`]
    ])("rejects %s", (_name, raw) => {
        expect(() => stripResponseFraming(raw, NONCE)).toThrow(TranslationError);
        try {
            stripResponseFraming(raw, NONCE);
        } catch (error) {
            expect(error).toMatchObject({ kind: "bad-response" });
        }
    });
});
