/*
 * Theme contract for the plugin stylesheet.
 *
 * Discord themes override semantic variables; legacy tokens such as
 * `--text-normal` can resolve to the background colour in current themes.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(
    join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate", "styles.css"),
    "utf8"
);

const ALLOWED_THEME_TOKENS = new Set([
    "--text-default",
    "--text-muted",
    "--text-subtle",
    "--text-link",
    "--text-danger",
    "--status-danger",
    "--status-warning",
    "--status-positive",
    "--green-360",
    "--brand-500",
    "--brand-experiment"
]);

describe("plugin stylesheet", () => {
    it("does not rely on legacy Discord text tokens", () => {
        expect(css).not.toContain("--text-normal");
        expect(css).not.toContain("--text-positive");
        expect(css).not.toContain("--text-warning");
    });

    it("uses current theme tokens with safe fallbacks", () => {
        for (const match of css.matchAll(/var\((--[a-z0-9-]+)/gi)) {
            expect(ALLOWED_THEME_TOKENS.has(match[1]!), `unexpected theme token ${match[1]}`).toBe(true);
        }

        expect(css).toMatch(/\.vc-st-accessory\s*\{[^}]*color:\s*var\(--text-default,\s*currentColor\)/s);
    });

    it("keeps accessory links readable in every theme", () => {
        expect(css).toMatch(/\.vc-st-link-button\s*\{[^}]*color:\s*var\(--text-link,\s*var\(--brand-500,/s);
    });
});
