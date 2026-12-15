/*
 * SmartTranslate — plugin settings.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { OptionType } from "@utils/types";

import { endpointHost, isKnownEndpoint } from "./core/endpoints";
import { resolveLocale, t, type Locale, type MessageKey } from "./core/i18n";
import { LANGUAGES, languageLabel } from "./core/languages";
import { PROVIDER_PRESETS } from "./providers";
import { cl, testConnection } from "./utils";

function currentLocale(): Locale {
    return resolveLocale(settings.store.uiLanguage);
}

function tr(key: MessageKey, vars?: Record<string, string | number>): string {
    return t(currentLocale(), key, vars);
}

function languageOptions(defaultCode: string) {
    const locale = currentLocale();
    return LANGUAGES.map(language => ({
        label: languageLabel(language.code, locale),
        value: language.code,
        default: language.code === defaultCode
    }));
}

function EndpointWarning() {
    const { endpoint, uiLanguage } = settings.use(["endpoint", "uiLanguage"]);
    if (!endpoint || isKnownEndpoint(endpoint)) return null;

    const locale = resolveLocale(uiLanguage);
    const host = endpointHost(endpoint);
    return (
        <div className={cl("warning")}>
            {host
                ? t(locale, "settings.endpointWarning.host", { host })
                : t(locale, "settings.endpointWarning.invalid")}
            {" "}
            {t(locale, "settings.endpointWarning.trusted")}
        </div>
    );
}

function ConnectionTestButton() {
    const { uiLanguage } = settings.use(["uiLanguage"]);
    const locale = resolveLocale(uiLanguage);
    return (
        <Button onClick={() => void testConnection()}>
            {t(locale, "settings.connectionTest.button")}
        </Button>
    );
}

export const settings = definePluginSettings({
    uiLanguage: {
        type: OptionType.SELECT,
        get displayName() {
            return tr("settings.uiLanguage.displayName");
        },
        get description() {
            return tr("settings.uiLanguage.description");
        },
        options: [
            { label: "Español", value: "es", default: true },
            { label: "English", value: "en" }
        ]
    },
    provider: {
        type: OptionType.SELECT,
        get displayName() {
            return tr("settings.provider.displayName");
        },
        get description() {
            return tr("settings.provider.description");
        },
        get options() {
            return [
                { label: PROVIDER_PRESETS.groq.label, value: "groq", default: true },
                { label: PROVIDER_PRESETS.gemini.label, value: "gemini" },
                { label: PROVIDER_PRESETS.openrouter.label, value: "openrouter" },
                { label: tr("settings.provider.custom"), value: "custom" }
            ];
        }
    },
    apiKey: {
        type: OptionType.STRING,
        get displayName() {
            return tr("settings.apiKey.displayName");
        },
        get description() {
            return tr("settings.apiKey.description");
        },
        default: "",
        componentProps: { type: "password" }
    },
    endpoint: {
        type: OptionType.STRING,
        get displayName() {
            return tr("settings.endpoint.displayName");
        },
        get description() {
            return tr("settings.endpoint.description");
        },
        default: ""
    },
    endpointWarning: {
        type: OptionType.COMPONENT,
        component: EndpointWarning
    },
    model: {
        type: OptionType.STRING,
        get displayName() {
            return tr("settings.model.displayName");
        },
        get description() {
            return tr("settings.model.description");
        },
        default: ""
    },
    connectionTest: {
        type: OptionType.COMPONENT,
        component: ConnectionTestButton
    },
    targetLanguage: {
        type: OptionType.SELECT,
        get displayName() {
            return tr("settings.targetLanguage.displayName");
        },
        get description() {
            return tr("settings.targetLanguage.description");
        },
        get options() {
            return languageOptions("es");
        }
    },
    outgoingLanguage: {
        type: OptionType.SELECT,
        get displayName() {
            return tr("settings.outgoingLanguage.displayName");
        },
        get description() {
            return tr("settings.outgoingLanguage.description");
        },
        get options() {
            return languageOptions("en");
        }
    },
    includeContext: {
        type: OptionType.BOOLEAN,
        get displayName() {
            return tr("settings.includeContext.displayName");
        },
        get description() {
            return tr("settings.includeContext.description");
        },
        default: true
    },
    contextMessages: {
        type: OptionType.SLIDER,
        get displayName() {
            return tr("settings.contextMessages.displayName");
        },
        get description() {
            return tr("settings.contextMessages.description");
        },
        markers: [1, 2, 3, 4, 5, 6, 7, 8],
        default: 4,
        stickToMarkers: true
    },
    autoTranslate: {
        type: OptionType.BOOLEAN,
        get displayName() {
            return tr("settings.autoTranslate.displayName");
        },
        get description() {
            return tr("settings.autoTranslate.description");
        },
        default: false
    }
}, {
    endpoint: {
        hidden() {
            return this.store.provider !== "custom";
        }
    },
    contextMessages: {
        hidden() {
            return !this.store.includeContext;
        }
    }
});
