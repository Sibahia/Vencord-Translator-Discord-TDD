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

    it("scopes the layered rainbow aura to SmartTranslate's chat bar button", () => {
        expect(css).not.toMatch(/buttonContainer_|expression-picker-chat-input-button|_F7qvhY/);

        const container = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(container).toMatch(/position:\s*relative;/);
        expect(container).toMatch(/overflow:\s*visible;/);
        expect(container).not.toContain("filter:");

        const aura = /\.vc-chatbar-button:has\(\.vc-st-icon\)::before\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(aura).toMatch(/position:\s*absolute;/);
        expect(aura).toMatch(/inset:\s*-3px;/);
        expect(aura).toMatch(/z-index:\s*-1;/);
        expect(aura).toMatch(/pointer-events:\s*none;/);
        expect(aura).toMatch(/filter:\s*blur\(12px\);/);
        expect(css).toMatch(/conic-gradient\(\s*from var\(--vc-st-aura-angle\),\s*#58f2e8,\s*#57f287,\s*#9b59b6,\s*#eb459e,\s*#5865f2,\s*#58f2e8\s*\)/s);

        const surface = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s*>\s*:first-child\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(surface).toMatch(/position:\s*relative;/);
        expect(surface).toMatch(/z-index:\s*1;/);
        expect(surface).toMatch(/overflow:\s*hidden;/);
        expect(surface).toMatch(/border-radius:\s*8px;/);
        expect(css).toMatch(/>\s*:first-child:hover\s*\{[^}]*background:\s*rgba\(255,\s*255,\s*255,\s*0\.08\);/s);

        const spotlight = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s*>\s*:first-child::after\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(spotlight).toMatch(/z-index:\s*2;/);
        expect(spotlight).toMatch(/pointer-events:\s*none;/);
        expect(css).toMatch(/radial-gradient\(\s*circle 80px at var\(--vc-st-mouse-x, 50%\) var\(--vc-st-mouse-y, 50%\),\s*rgba\(255, 255, 255, 0\.45\),\s*transparent 80%\s*\)/s);

        const icon = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s+\.vc-st-icon\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(icon).toMatch(/z-index:\s*3;/);
        expect(icon).toMatch(/color:\s*#ffffff;/);
        expect(icon).toMatch(/filter:\s*drop-shadow\(0 1px 3px rgba\(0, 0, 0, 0\.6\)\);/);

        const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
        expect(reduced).toMatch(/animation:\s*none;/);
        expect(reduced).toMatch(/transition:\s*none;/);
    });

    it("tracks the pointer for the chat button spotlight without re-rendering", () => {
        const button = readFileSync(
            join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate", "ui", "ChatBarButton.tsx"),
            "utf8"
        );
        expect(button).toContain("buttonProps={{");
        expect(button).toContain("onMouseMove");
        expect(button).toContain('setProperty("--vc-st-mouse-x"');
        expect(button).toContain('setProperty("--vc-st-mouse-y"');
        expect(button).not.toMatch(/_F7qvhY|expressiveWrapper/);
    });

    it("keeps accessory links readable in every theme", () => {
        expect(css).toMatch(/\.vc-st-link-button\s*\{[^}]*color:\s*var\(--text-link,\s*var\(--brand-500,/s);
    });
});
