/*
 * API key field contract: a password input with an in-field eye toggle that
 * follows Discord's native colours and metrics.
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
        expect(field).toContain("title=");
        expect(field).toContain("settings.apiKey.show");
        expect(field).toContain("settings.apiKey.hide");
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

        expect(rule(".vc-st-apikey-field input")).toContain("padding-right: 36px");
    });

    it("positions the eye button inside the field with native colours", () => {
        const toggle = rule(".vc-st-apikey-toggle");
        expect(toggle).toContain("position: absolute");
        expect(toggle).toContain("right: 8px");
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
