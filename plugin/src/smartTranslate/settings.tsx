/*
 * SmartTranslate — plugin settings.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import {
    OptionType,
    type PluginSettingNumberDef,
    type PluginSettingStringDef
} from "@utils/types";

import { HISTORY_LIMIT_OPTIONS } from "./core/autoTranslate";
import { endpointHost, isKnownEndpoint } from "./core/endpoints";
import { resolveLocale, t, type Locale, type MessageKey } from "./core/i18n";
import { LANGUAGES, languageLabel } from "./core/languages";
import { PROVIDER_PRESETS, type ProviderId } from "./providers";
import {
    credentialSettingKey,
    type CredentialField,
    type CredentialStore
} from "./providers/credentials";
import { ApiKeyField } from "./ui/ApiKeyField";
import { ModelCatalog } from "./ui/ModelCatalog";
import { UsageSummary } from "./ui/UsageSummary";
import { cl, onAutoTranslateIncomingSettingChanged, testConnection } from "./utils";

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

function credentialLabels(field: CredentialField): { name: MessageKey; description: MessageKey; } {
    switch (field) {
        case "apiKey":
            return { name: "settings.apiKey.displayName", description: "settings.apiKey.description" };
        case "endpoint":
            return { name: "settings.endpoint.displayName", description: "settings.endpoint.description" };
        case "model":
            return { name: "settings.model.displayName", description: "settings.model.description" };
    }
}

/** One setting per provider and field, visible only for the active provider. */
function credentialSetting(provider: ProviderId, field: CredentialField): PluginSettingStringDef {
    const labels = credentialLabels(field);
    return {
        type: OptionType.STRING,
        get displayName() {
            return tr(labels.name);
        },
        get description() {
            return tr(labels.description);
        },
        default: "",
        hidden() {
            return this.store.provider !== provider;
        },
        ...(field === "apiKey" ? { componentProps: { type: "password" } } : {})
    };
}

/** Legacy global field: kept only as a migration source, never rendered. */
function hiddenCredentialSetting(field: CredentialField): PluginSettingStringDef {
    const labels = credentialLabels(field);
    return {
        type: OptionType.STRING,
        get displayName() {
            return tr(labels.name);
        },
        get description() {
            return tr(labels.description);
        },
        default: "",
        hidden: true,
        ...(field === "apiKey" ? { componentProps: { type: "password" } } : {})
    };
}

function hiddenInternalString(defaultValue = ""): PluginSettingStringDef {
    return {
        type: OptionType.STRING,
        displayName: "Internal",
        description: "Internal SmartTranslate state.",
        default: defaultValue,
        hidden: true
    };
}

function hiddenInternalNumber(): PluginSettingNumberDef {
    return {
        type: OptionType.NUMBER,
        displayName: "Internal",
        description: "Internal SmartTranslate state.",
        default: 0,
        hidden: true
    };
}

function ApiKeyFieldRow() {
    const store = settings.use() as unknown as CredentialStore;
    const provider = typeof store.provider === "string" ? store.provider : "groq";
    const key = credentialSettingKey(provider, "apiKey");
    const value = typeof store[key] === "string" ? store[key] as string : "";
    const locale = resolveLocale(store.uiLanguage);

    return (
        <ApiKeyField
            id={key}
            label={t(locale, "settings.apiKey.displayName")}
            description={t(locale, "settings.apiKey.description")}
            value={value}
            locale={locale}
            onChange={next => {
                (settings.store as unknown as Record<string, string>)[key] = next;
            }}
        />
    );
}

function EndpointWarning() {
    const store = settings.use() as unknown as CredentialStore;
    const provider = typeof store.provider === "string" ? store.provider : "groq";
    const rawEndpoint = store[credentialSettingKey(provider, "endpoint")];
    const endpoint = typeof rawEndpoint === "string" ? rawEndpoint : "";
    if (!endpoint || isKnownEndpoint(endpoint)) return null;

    const locale = resolveLocale(store.uiLanguage);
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
    apiKeyField: {
        type: OptionType.COMPONENT,
        component: ApiKeyFieldRow
    },
    groqEndpoint: credentialSetting("groq", "endpoint"),
    groqModel: credentialSetting("groq", "model"),
    geminiEndpoint: credentialSetting("gemini", "endpoint"),
    geminiModel: credentialSetting("gemini", "model"),
    openrouterEndpoint: credentialSetting("openrouter", "endpoint"),
    openrouterModel: credentialSetting("openrouter", "model"),
    customEndpoint: credentialSetting("custom", "endpoint"),
    customModel: credentialSetting("custom", "model"),
    modelCatalog: {
        type: OptionType.COMPONENT,
        component: ModelCatalog
    },
    endpointWarning: {
        type: OptionType.COMPONENT,
        component: EndpointWarning
    },
    groqApiKey: hiddenCredentialSetting("apiKey"),
    geminiApiKey: hiddenCredentialSetting("apiKey"),
    openrouterApiKey: hiddenCredentialSetting("apiKey"),
    customApiKey: hiddenCredentialSetting("apiKey"),
    apiKey: hiddenCredentialSetting("apiKey"),
    endpoint: hiddenCredentialSetting("endpoint"),
    model: hiddenCredentialSetting("model"),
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
    },
    autoTranslateIncoming: {
        type: OptionType.BOOLEAN,
        get displayName() {
            return tr("settings.autoTranslateIncoming.displayName");
        },
        get description() {
            return tr("settings.autoTranslateIncoming.description");
        },
        default: false,
        onChange() {
            onAutoTranslateIncomingSettingChanged();
        }
    },
    incomingHistoryLimit: {
        type: OptionType.SLIDER,
        get displayName() {
            return tr("settings.incomingHistoryLimit.displayName");
        },
        get description() {
            return tr("settings.incomingHistoryLimit.description");
        },
        markers: [...HISTORY_LIMIT_OPTIONS],
        default: 0,
        stickToMarkers: true,
        hidden() {
            return !this.store.autoTranslateIncoming;
        }
    },
    usageSummary: {
        type: OptionType.COMPONENT,
        component: UsageSummary
    },
    usageDate: hiddenInternalString(),
    usageInputTokens: hiddenInternalNumber(),
    usageOutputTokens: hiddenInternalNumber(),
    usageTotalTokens: hiddenInternalNumber()
}, {
    contextMessages: {
        hidden() {
            return !this.store.includeContext;
        }
    }
});
