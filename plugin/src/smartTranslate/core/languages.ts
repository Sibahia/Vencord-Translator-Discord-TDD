/*
 * SmartTranslate — curated language list for the target selector.
 * Deliberately small: every entry must be a language the model can render naturally.
 */

export interface Language {
    code: string;
    name: string;
}

export const LANGUAGES: readonly Language[] = [
    { code: "en", name: "English" },
    { code: "es", name: "Spanish" },
    { code: "pt", name: "Portuguese" },
    { code: "fr", name: "French" },
    { code: "de", name: "German" },
    { code: "it", name: "Italian" },
    { code: "nl", name: "Dutch" },
    { code: "pl", name: "Polish" },
    { code: "ru", name: "Russian" },
    { code: "uk", name: "Ukrainian" },
    { code: "tr", name: "Turkish" },
    { code: "ar", name: "Arabic" },
    { code: "he", name: "Hebrew" },
    { code: "hi", name: "Hindi" },
    { code: "ja", name: "Japanese" },
    { code: "ko", name: "Korean" },
    { code: "zh", name: "Chinese (Simplified)" },
    { code: "zh-TW", name: "Chinese (Traditional)" },
    { code: "vi", name: "Vietnamese" },
    { code: "th", name: "Thai" },
    { code: "id", name: "Indonesian" },
    { code: "sv", name: "Swedish" },
    { code: "fi", name: "Finnish" }
];

const BY_CODE = new Map(LANGUAGES.map(language => [language.code.toLowerCase(), language]));
const BY_NAME = new Map(LANGUAGES.map(language => [language.name.toLowerCase(), language]));

/** Accepts a code (`pt`), a name (`Portuguese`) or a regional tag (`pt-BR`). */
export function resolveLanguage(input: string | undefined | null): Language | null {
    if (!input) return null;

    const normalized = input.trim().toLowerCase();
    const direct = BY_CODE.get(normalized) ?? BY_NAME.get(normalized);
    if (direct) return direct;

    const base = normalized.split(/[-_]/)[0];
    return base ? BY_CODE.get(base) ?? null : null;
}

/** Display name used in the prompt; unknown codes pass through as-is. */
export function languageName(code: string): string {
    return resolveLanguage(code)?.name ?? code.trim();
}

export function isSupportedLanguage(code: string): boolean {
    return resolveLanguage(code) !== null;
}
