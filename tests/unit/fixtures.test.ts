import { describe, expect, it } from "vitest";

import { MESSAGE_FIXTURES } from "../fixtures/messages";
import { createSafeNonce, isLossless, sanitize } from "@core/sanitizer";

describe("fixtures", () => {
    it.each(MESSAGE_FIXTURES.map(fixture => [fixture.name, fixture] as const))(
        "round-trips %s",
        (_name, fixture) => {
            const nonce = createSafeNonce(fixture.text, () => "fixture1");
            expect(isLossless(fixture.text, nonce)).toBe(true);
        }
    );

    it.each(MESSAGE_FIXTURES.filter(fixture => fixture.extracted.length > 0)
        .map(fixture => [fixture.name, fixture] as const))(
        "extracts protected syntax in %s",
        (_name, fixture) => {
            const nonce = createSafeNonce(fixture.text, () => "fixture1");
            const { text, tokens } = sanitize(fixture.text, nonce);

            for (const value of fixture.extracted) {
                expect(tokens).toContain(value);
                expect(text).not.toContain(value);
            }
        }
    );
});
