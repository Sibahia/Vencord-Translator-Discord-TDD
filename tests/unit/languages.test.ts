import { describe, expect, it } from "vitest";

import { languageLabel, languageName, targetLanguageFor } from "@core/languages";

describe("language selection", () => {
    it("keeps incoming and outgoing targets independent", () => {
        const settings = { targetLanguage: "es", outgoingLanguage: "en" };

        expect(targetLanguageFor("incoming", settings)).toBe("es");
        expect(targetLanguageFor("outgoing", settings)).toBe("en");
    });

    it("keeps canonical English language names for the prompt", () => {
        expect(languageName("es")).toBe("Spanish");
        expect(languageName("en")).toBe("English");
    });

    it("localizes labels without touching prompt names", () => {
        expect(languageLabel("es", "es")).toBe("Español");
        expect(languageLabel("es", "en")).toBe("Spanish");
        expect(languageLabel("en", "en")).toBe("English");
        expect(languageLabel("Spanish", "es")).toBe("Español");
        expect(languageLabel("Unknown", "es")).toBe("Unknown");
    });
});
