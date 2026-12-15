import { describe, expect, it } from "vitest";

import { MESSAGE_KEYS, SUPPORTED_LOCALES, resolveLocale, t } from "@core/i18n";

describe("i18n", () => {
    it("falls back to Spanish for unknown locale values", () => {
        expect(resolveLocale("en")).toBe("en");
        expect(resolveLocale("es")).toBe("es");
        expect(resolveLocale(undefined)).toBe("es");
        expect(resolveLocale("fr")).toBe("es");
    });

    it("defines every message in every supported locale", () => {
        for (const locale of SUPPORTED_LOCALES) {
            for (const key of MESSAGE_KEYS) {
                const value = t(locale, key);
                expect(value, `${locale}:${key}`).not.toBe("");
                expect(value, `${locale}:${key}`).not.toBe(key);
            }
        }
    });

    it("translates user-facing strings and interpolates values", () => {
        expect(t("es", "accessory.translating")).toBe("Traduciendo…");
        expect(t("en", "accessory.translating")).toBe("Translating…");
        expect(t("es", "accessory.translatedFrom", { language: "inglés" }))
            .toBe("traducido del inglés");
        expect(t("es", "settings.endpointWarning.host", { host: "example.com" }))
            .toContain("example.com");
        expect(t("es", "error.unauthorized")).toBe("El endpoint rechazó la API key.");
    });
});
