/*
 * API key field contract: a password input with an in-field eye toggle that
 * follows Discord's native colours, metrics and tooltip.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..", "plugin", "src", "smartTranslate");

function read(path: string): string {
    return readFileSync(join(root, path), "utf8");
}

const field = read(join("ui", "ApiKeyField.tsx"));
const settings = read("settings.tsx");
const css = read("styles.css");

function rule(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "s").exec(css)?.[1] ?? "";
}

describe("API key visibility field", () => {
    it("toggles the input between password and text from local state", () => {
        expect(field).toContain("useState(false)");
        expect(field).toContain('type={showApiKey ? "text" : "password"}');
    });

    it("renders an accessible non-submit button with localized labels", () => {
        expect(field).toContain('type="button"');
        expect(field).toContain("aria-label=");
        expect(field).toContain("settings.apiKey.show");
        expect(field).toContain("settings.apiKey.hide");
    });

    it("uses Discord's Tooltip instead of the browser title attribute", () => {
        expect(field).toContain("<Tooltip");
        expect(field).not.toMatch(/\btitle=/);
    });

    it("keeps TextInput's native styling by not overriding its className", () => {
        const input = /<TextInput[\s\S]*?\/>/.exec(field)?.[0] ?? "";
        expect(input).not.toBe("");
        expect(input).not.toContain("className=");
        expect(input).not.toContain("style=");
    });

    it("uses open and crossed-out eye icons that inherit the current colour", () => {
        expect(field).toContain("EyeIcon");
        expect(field).toContain("EyeOffIcon");
        expect(field).toContain('fill="currentColor"');
    });

    it("wraps the input and button in a relative flex container", () => {
        const wrapper = rule(".vc-st-apikey-field");
        expect(wrapper).toContain("position: relative");
        expect(wrapper).toContain("display: flex");
        expect(wrapper).toContain("align-items: center");
    });

    it("lets Discord's native wrapper paint the input surface", () => {
        const input = rule(".vc-st-apikey-field input");
        expect(input).toContain("padding-inline-end: 38px");
        // The native TextInput wrapper already owns background, border, radius and height.
        for (const prop of ["background", "border", "border-radius", "height", "outline"]) {
            expect(input, prop).not.toMatch(new RegExp(`(^|;)\\s*${prop}\\s*:`));
        }
        expect(css).not.toContain(".vc-st-apikey-field input:focus");
    });

    it("positions the eye button inside the field with native colours", () => {
        const toggle = rule(".vc-st-apikey-toggle");
        expect(toggle).toContain("position: absolute");
        expect(toggle).toContain("top: 50%");
        expect(toggle).toContain("right: 8px");
        expect(toggle).toContain("transform: translateY(-50%)");
        expect(toggle).toContain("background: transparent");
        expect(toggle).toContain("border: none");
        expect(toggle).toContain("cursor: pointer");
        expect(toggle).toContain("display: flex");
        expect(toggle).toContain("align-items: center");
        expect(toggle).toContain("color: var(--interactive-normal)");
        expect(toggle).toContain("transition: color 0.15s ease");

        expect(rule(".vc-st-apikey-toggle:hover")).toContain("color: var(--interactive-hover)");
    });

    it("binds the visible field to the active provider's stored key", () => {
        expect(settings).toContain("apiKeyField:");
        expect(settings).toContain("ApiKeyField");
        expect(settings).toContain('credentialSettingKey(provider, "apiKey")');
        expect(settings).toContain("hiddenCredentialSetting");
    });
});
