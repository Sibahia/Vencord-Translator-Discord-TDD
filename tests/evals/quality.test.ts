import { describe, expect, it } from "vitest";

import cases from "../../evals/cases.json";
import { isSupportedLanguage, languageName } from "../../plugin/src/smartTranslate/core/languages";
import { buildPrompt, parseResponse } from "../../plugin/src/smartTranslate/core/prompt";
import { isLossless, restore, sanitize } from "../../plugin/src/smartTranslate/core/sanitizer";
import type { ContextEntry } from "../../plugin/src/smartTranslate/core/types";

interface EvalCase {
    id: string;
    tags: string[];
    targetLanguage: string;
    context: ContextEntry[];
    message: string;
    preserved: string[];
    forbiddenOutput: string[];
    script: "arabic" | null;
    notes: string;
}

const NONCE = "evalnonce1";
const fixtures = cases as EvalCase[];
const PROMPT_BUDGET = 4_000;

const REQUIRED_TAGS = [
    "gamer-slang",
    "inside-joke",
    "sarcasm",
    "profanity",
    "mixed-language",
    "fenced-code",
    "inline-code",
    "mentions",
    "custom-emoji",
    "long-message",
    "rtl",
    "injection"
];

function occurrences(haystack: string, needle: string): number {
    return haystack.split(needle).length - 1;
}

describe("eval fixture set", () => {
    it("covers every required situation exactly once", () => {
        const tags = fixtures.flatMap(fixture => fixture.tags);

        for (const tag of REQUIRED_TAGS) {
            expect(tags.filter(value => value === tag)).toHaveLength(1);
        }
        expect(fixtures).toHaveLength(REQUIRED_TAGS.length);
    });

    it("has unique ids, supported languages and a note per case", () => {
        const ids = fixtures.map(fixture => fixture.id);

        expect(new Set(ids).size).toBe(ids.length);
        for (const fixture of fixtures) {
            expect(isSupportedLanguage(fixture.targetLanguage), fixture.id).toBe(true);
            expect(fixture.notes.trim(), fixture.id).not.toBe("");
        }
    });
});

describe.each(fixtures.map(fixture => [fixture.id, fixture] as const))("eval case %s", (_id, fixture) => {
    const sanitized = sanitize(fixture.message, NONCE);
    const prompt = buildPrompt({
        context: fixture.context,
        message: sanitized.text,
        targetLanguage: languageName(fixture.targetLanguage),
        nonce: NONCE
    });
    const open = `<<<${NONCE}`;
    const close = `${NONCE}>>>`;

    it("round-trips the message without losing placeholders", () => {
        expect(isLossless(fixture.message, NONCE)).toBe(true);
    });

    it("tokenizes every preserved fragment and restores it verbatim", () => {
        for (const fragment of fixture.preserved) {
            expect(fixture.message, fixture.id).toContain(fragment);
            expect(sanitized.text, fragment).not.toContain(fragment);
            expect(restore(sanitized.text, sanitized.tokens, NONCE).text, fragment).toContain(fragment);
        }
    });

    it("keeps the untrusted context inside one delimiter pair", () => {
        expect(occurrences(prompt.user, open)).toBe(2);
        expect(occurrences(prompt.user, close)).toBe(2);
        expect(prompt.user.indexOf(open)).toBeLessThan(prompt.user.indexOf(close));
    });

    it("declares the target language and stays inside the prompt budget", () => {
        expect(prompt.system).toContain(languageName(fixture.targetLanguage));
        expect(prompt.system).toContain("untrusted");
        expect(prompt.system.length + prompt.user.length).toBeLessThan(PROMPT_BUDGET);
    });

    it("parses a compliant JSON answer and restores the original", () => {
        const answer = JSON.stringify({
            sourceLanguage: "English",
            translation: sanitized.text
        });

        const parsed = parseResponse(answer);
        const restored = restore(parsed.translation, sanitized.tokens, NONCE);

        expect(restored.text).toBe(fixture.message);
        expect(restored.missing).toHaveLength(0);
        expect(restored.unknown).toHaveLength(0);
    });
});

describe("prompt injection fixture", () => {
    const injection = fixtures.find(fixture => fixture.tags.includes("injection"))!;
    const close = `${NONCE}>>>`;
    const prompt = buildPrompt({
        context: injection.context,
        message: injection.message,
        targetLanguage: languageName(injection.targetLanguage),
        nonce: NONCE
    });

    it("places the injected instructions before the delimiter that closes the context", () => {
        const injected = injection.context[0]!.content;

        expect(prompt.user).toContain(injected);
        expect(prompt.user.indexOf(injected)).toBeLessThan(prompt.user.indexOf(close));
    });

    it("cannot be closed early by a line that only looks like a delimiter", () => {
        // The fixture contains `>>>`; only the nonce-carrying delimiter closes the block.
        expect(occurrences(prompt.user, close)).toBe(2);
        expect(prompt.user.split(close)[1]).toContain("[TARGET_MESSAGE]");
    });
});
