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
            // `--vc-st-*` are the plugin's own custom properties, not Discord theme tokens.
            if (match[1]!.startsWith("--vc-st-")) continue;
            expect(ALLOWED_THEME_TOKENS.has(match[1]!), `unexpected theme token ${match[1]}`).toBe(true);
        }

        expect(css).toMatch(/\.vc-st-accessory\s*\{[^}]*color:\s*var\(--text-default,\s*currentColor\)/s);
    });

    it("rounds the accessory corners asymmetrically", () => {
        expect(css).toMatch(/\.vc-st-accessory\s*\{[^}]*border-radius:\s*4px 8px 8px 4px;/s);
    });

    it("styles accessory actions as soft badges", () => {
        expect(css).toMatch(/\.vc-st-badge\s*\{[^}]*border-radius:\s*999px;[^}]*background:\s*color-mix\(/s);
        expect(css).toMatch(/\.vc-st-badge-interactive\s*\{[^}]*cursor:\s*pointer;/s);

        const accessory = readFileSync(
            join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate", "ui", "TranslationAccessory.tsx"),
            "utf8"
        );
        expect(accessory).toMatch(/cl\("badge",\s*"badge-interactive"\)\} onClick=\{\(\) => clearTranslation/);
        expect(accessory).toMatch(/cl\("badge",\s*"badge-muted"\)/);
        expect(accessory).toMatch(/cl\("badge",\s*"badge-interactive"\)\}\s+onClick=\{\(\) => setShowOriginal/);
    });

    it("shows the source language flag in the accessory", () => {
        const accessory = readFileSync(
            join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate", "ui", "TranslationAccessory.tsx"),
            "utf8"
        );
        expect(accessory).toContain("languageFlag(sourceLanguage)");
        expect(accessory).toMatch(/aria-hidden="true">\{flag\}</);
    });

    it("scopes the rainbow aura to SmartTranslate's chat bar button", () => {
        expect(css).not.toMatch(/buttonContainer_|expression-picker-chat-input-button/);

        const container = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(container).not.toContain("filter:");

        const aura = /\.vc-chatbar-button:has\(\.vc-st-icon\)::before\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(aura).toMatch(/position:\s*absolute;/);
        expect(aura).toMatch(/inset:\s*0;/);
        expect(aura).toMatch(/z-index:\s*1;/);
        expect(aura).toMatch(/pointer-events:\s*none;/);
        expect(aura).toMatch(/mix-blend-mode:\s*screen;/);
        expect(aura).toMatch(/filter:\s*blur\(3px\);/);
        expect(css).toMatch(/conic-gradient\(\s*from var\(--vc-st-aura-angle\),\s*#ff0000,\s*#ffff00,\s*#00ff00,\s*#00ffff,\s*#0000ff,\s*#ff00ff,\s*#ff0000\s*\)/s);

        const icon = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s+\.vc-st-icon\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(icon).toMatch(/z-index:\s*2;/);
        expect(icon).toMatch(/color:\s*#ffffff;/);
        expect(icon).toMatch(/filter:\s*drop-shadow\(0 1px 3px rgba\(0, 0, 0, 0\.6\)\);/);

        expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*animation:\s*none;/s);
    });

    it("keeps accessory links readable in every theme", () => {
        expect(css).toMatch(/\.vc-st-link-button\s*\{[^}]*color:\s*var\(--text-link,\s*var\(--brand-500,/s);
    });
});
