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
    "--text-danger",
    "--status-danger",
    "--status-warning",
    "--status-positive",
    "--green-360",
    "--interactive-normal",
    "--interactive-hover",
    "--interactive-active",
    "--background-base-low",
    "--background-secondary",
    "--background-tertiary",
    "--background-modifier-accent",
    "--background-modifier-hover",
    "--border-subtle",
    "--button-secondary-background",
    "--button-secondary-background-hover"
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

    it("renders the translation card with native Discord surfaces", () => {
        const card = /\.vc-st-accessory\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(card).toMatch(/background:\s*var\(--background-base-low,\s*var\(--background-secondary,\s*transparent\)\);/);
        expect(card).toMatch(/border:\s*1px solid var\(--border-subtle,\s*var\(--background-modifier-accent,\s*transparent\)\);/);
        expect(card).toMatch(/border-radius:\s*8px;/);
        expect(card).toMatch(/color:\s*var\(--text-default,\s*currentColor\);/);
        // Fully neutral: no coloured accent bar on the left edge.
        expect(card).not.toContain("border-left");
        // No fixed bluish/indigo fill: the card is pure theme surface.
        expect(card).not.toContain("color-mix(");
        expect(card).not.toContain("rgba(");

        const icon = /\.vc-st-accessory-icon\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(icon).toMatch(/color:\s*var\(--interactive-normal,\s*#949ba4\);/);
    });

    it("styles accessory actions as quiet native buttons", () => {
        const badge = /\.vc-st-badge\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(badge).toMatch(/padding:\s*1px 8px;/);
        expect(badge).toMatch(/border-radius:\s*999px;/);
        expect(badge).toMatch(/font-size:\s*0\.75rem;/);
        expect(badge).toMatch(/background:\s*transparent;/);

        const muted = /\.vc-st-badge-muted\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(muted).toMatch(/background:\s*var\(--background-tertiary,\s*var\(--background-modifier-accent,\s*transparent\)\);/);
        expect(muted).toMatch(/color:\s*var\(--text-muted,\s*var\(--text-subtle,\s*currentColor\)\);/);

        const interactive = /\.vc-st-badge-interactive\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(interactive).toMatch(/border-color:\s*var\(--border-subtle,/);
        expect(interactive).toMatch(/background:\s*var\(--button-secondary-background,\s*var\(--background-modifier-hover,\s*rgba\(255, 255, 255, 0\.08\)\)\);/);
        expect(interactive).toMatch(/color:\s*var\(--interactive-active,\s*var\(--text-default,\s*currentColor\)\);/);
        expect(interactive).toMatch(/cursor:\s*pointer;/);
        expect(interactive).toMatch(/transition:\s*background-color 0\.15s ease;/);
        expect(css).toMatch(
            /\.vc-st-badge-interactive:hover,\s*\.vc-st-badge-interactive:focus-visible\s*\{[^}]*background:\s*var\(--button-secondary-background-hover,\s*rgba\(255, 255, 255, 0\.14\)\);/s
        );

        const accessory = readFileSync(
            join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate", "ui", "TranslationAccessory.tsx"),
            "utf8"
        );
        expect(accessory).toMatch(/cl\("badge",\s*"badge-interactive"\)\}\s+onClick=\{\(\) => dismissTranslation\(message\.id, content, targetLanguage\)\}/);
        expect(accessory).toMatch(/cl\("badge",\s*"badge-muted"\)/);
        expect(accessory).toMatch(/cl\("badge",\s*"badge-interactive"\)\}\s+onClick=\{\(\) => setShowOriginal/);
        // Retry must share the exact same button treatment as Original and Dismiss.
        expect(accessory).toMatch(/cl\("badge",\s*"badge-interactive"\)\}\s+onClick=\{\(\) => void retryTranslation/);
        expect(accessory).not.toContain("link-button");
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
        expect(aura).toMatch(/top:\s*50%;/);
        expect(aura).toMatch(/left:\s*50%;/);
        expect(aura).toMatch(/width:\s*20px;/);
        expect(aura).toMatch(/height:\s*20px;/);
        expect(aura).toMatch(/transform:\s*translate\(-50%, -50%\);/);
        expect(aura).toMatch(/z-index:\s*-1;/);
        expect(aura).toMatch(/pointer-events:\s*none;/);
        expect(aura).toMatch(/filter:\s*blur\(7px\);/);
        expect(aura).toMatch(/opacity:\s*0;/);
        expect(css).toMatch(/conic-gradient\(\s*from var\(--vc-st-aura-angle\),\s*#58f2e8,\s*#57f287,\s*#9b59b6,\s*#eb459e,\s*#5865f2,\s*#58f2e8\s*\)/s);
        expect(css).toMatch(/\.vc-chatbar-button:has\(\.vc-st-icon\):hover::before\s*\{[^}]*opacity:\s*0\.2;/s);
        expect(css).toMatch(/\.vc-chatbar-button:has\(\.vc-st-icon\):has\(\.vc-st-auto-translate\)::before\s*\{[^}]*opacity:\s*0\.85;[^}]*animation:\s*vc-st-aura/s);

        const surface = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s*>\s*:first-child\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(surface).toMatch(/position:\s*relative;/);
        expect(surface).toMatch(/z-index:\s*1;/);
        expect(surface).toMatch(/overflow:\s*hidden;/);
        expect(surface).toMatch(/border-radius:\s*8px;/);
        expect(css).toMatch(/>\s*:first-child:hover,\s*\.vc-chatbar-button:has\(\.vc-st-icon\)\s*>\s*:first-child:active\s*\{[^}]*background:\s*rgba\(88,\s*101,\s*242,\s*0\.18\);/s);

        const spotlight = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s*>\s*:first-child::after\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(spotlight).toMatch(/z-index:\s*1;/);
        expect(spotlight).toMatch(/pointer-events:\s*none;/);
        expect(css).toMatch(/radial-gradient\(\s*circle 80px at var\(--vc-st-mouse-x, 50%\) var\(--vc-st-mouse-y, 50%\),\s*rgba\(255, 255, 255, 0\.15\),\s*transparent 80%\s*\)/s);

        const icon = /\.vc-chatbar-button:has\(\.vc-st-icon\)\s+\.vc-st-icon\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(icon).toMatch(/z-index:\s*3;/);
        expect(icon).toMatch(/color:\s*var\(--interactive-normal,\s*#949ba4\);/);
        expect(icon).toMatch(/filter:\s*drop-shadow\(0 1px 2px rgba\(0, 0, 0, 0\.8\)\);/);
        expect(css).toMatch(/\.vc-chatbar-button:has\(\.vc-st-icon\):hover\s+\.vc-st-icon\s*\{[^}]*color:\s*var\(--interactive-hover,\s*#dbdee1\);/s);
        expect(css).toMatch(/\.vc-chatbar-button:has\(\.vc-st-icon\)\s+\.vc-st-icon\.vc-st-auto-translate\s*\{[^}]*color:\s*var\(--interactive-active,\s*#ffffff\);/s);

        const sparkle = /\.vc-st-sparkle\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(sparkle).toMatch(/position:\s*absolute;/);
        expect(sparkle).toMatch(/opacity:\s*0;/);
        expect(sparkle).toMatch(/pointer-events:\s*none;/);
        expect(css).toMatch(/\.vc-st-sparkle-1\s*\{[^}]*top:\s*3px;[^}]*left:\s*4px;/s);
        expect(css).toMatch(/\.vc-st-sparkle-2\s*\{[^}]*top:\s*4px;[^}]*right:\s*4px;/s);
        expect(css).toMatch(/\.vc-st-sparkle-3\s*\{[^}]*right:\s*5px;[^}]*bottom:\s*3px;/s);
        expect(css).toMatch(/>\s*:first-child:hover\s+\.vc-st-sparkle\s*\{[^}]*opacity:\s*0\.9;/s);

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
        expect(button).toMatch(/cl\("sparkle",\s*"sparkle-1"\)/);
        expect(button).toMatch(/cl\("sparkle",\s*"sparkle-2"\)/);
        expect(button).toMatch(/cl\("sparkle",\s*"sparkle-3"\)/);
        expect(button).toContain('fill="currentColor"');
        // Overriding onMouseLeave would break Vencord's Tooltip hide handler and stick the tooltip.
        expect(button).not.toMatch(/onMouseLeave\s*:/);
        expect(button).not.toMatch(/_F7qvhY|expressiveWrapper/);
    });

    it("keeps the accessory free of hardcoded indigo tints", () => {
        const card = /\.vc-st-accessory\s*\{([^}]*)\}/s.exec(css)?.[1] ?? "";
        expect(card).not.toMatch(/rgba\(88,\s*101,\s*242/);
        expect(css).not.toMatch(/\.vc-st-badge[^{]*\{[^}]*color-mix\(/s);
        expect(css).not.toContain(".vc-st-link-button");
    });
});
