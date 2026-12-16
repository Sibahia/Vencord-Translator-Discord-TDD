/*
 * SmartTranslate — curated language list for the target selectors.
 * Deliberately small: every entry must be a language the model can render naturally.
 */

import type { Locale } from "./i18n";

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

const SPANISH_NAMES: Record<string, string> = {
    en: "Inglés",
    es: "Español",
    pt: "Portugués",
    fr: "Francés",
    de: "Alemán",
    it: "Italiano",
    nl: "Neerlandés",
    pl: "Polaco",
    ru: "Ruso",
    uk: "Ucraniano",
    tr: "Turco",
    ar: "Árabe",
    he: "Hebreo",
    hi: "Hindi",
    ja: "Japonés",
    ko: "Coreano",
    zh: "Chino (simplificado)",
    "zh-TW": "Chino (tradicional)",
    vi: "Vietnamita",
    th: "Tailandés",
    id: "Indonesio",
    sv: "Sueco",
    fi: "Finés"
};

const FLAGS: Record<string, string> = {
    en: "🇬🇧",
    es: "🇪🇸",
    pt: "🇵🇹",
    fr: "🇫🇷",
    de: "🇩🇪",
    it: "🇮🇹",
    nl: "🇳🇱",
    pl: "🇵🇱",
    ru: "🇷🇺",
    uk: "🇺🇦",
    tr: "🇹🇷",
    ar: "🇸🇦",
    he: "🇮🇱",
    hi: "🇮🇳",
    ja: "🇯🇵",
    ko: "🇰🇷",
    zh: "🇨🇳",
    "zh-TW": "🇹🇼",
    vi: "🇻🇳",
    th: "🇹🇭",
    id: "🇮🇩",
    sv: "🇸🇪",
    fi: "🇫🇮"
};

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

/** Display label for selectors and metadata, localized without changing prompt names. */
export function languageLabel(code: string, locale: Locale): string {
    const language = resolveLanguage(code);
    if (!language) return code.trim();
    if (locale === "es") return SPANISH_NAMES[language.code] ?? language.name;
    return language.name;
}

/** Flag emoji for a supported language, or `null` when the code is unknown. */
export function languageFlag(code: string | undefined | null): string | null {
    const language = resolveLanguage(code);
    return language ? FLAGS[language.code] ?? null : null;
}

export function isSupportedLanguage(code: string): boolean {
    return resolveLanguage(code) !== null;
}

export type TranslationDirection = "incoming" | "outgoing";

export interface LanguageSettings {
    /** Language for messages the user translates to read. */
    targetLanguage: string;
    /** Language for the user's own messages before sending. */
    outgoingLanguage: string;
}

export function targetLanguageFor(direction: TranslationDirection, settings: LanguageSettings): string {
    return direction === "outgoing" ? settings.outgoingLanguage : settings.targetLanguage;
}
