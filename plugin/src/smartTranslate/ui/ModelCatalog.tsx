/*
 * SmartTranslate — model detection and selection in settings.
 * GPL-3.0-or-later.
 */

import { Button } from "@components/Button";
import { SettingsSection } from "@components/settings/tabs/plugins/components/Common";
import { Select, useEffect, useState } from "@webpack/common";

import { resolveLocale, t } from "../core/i18n";
import { PROVIDER_PRESETS, type ProviderId } from "../providers";
import {
    credentialSettingKey,
    type CredentialStore
} from "../providers/credentials";
import type { ModelInfo } from "../providers/models";
import { settings } from "../settings";
import { cachedModels, cl, detectModels, errorMessage } from "../utils";

function modelLabel(model: ModelInfo): string {
    return model.id;
}

export function ModelCatalog() {
    const store = settings.use() as unknown as CredentialStore;
    const provider = (typeof store.provider === "string" ? store.provider : "groq") as ProviderId;
    const locale = resolveLocale(store.uiLanguage);
    const modelKey = credentialSettingKey(provider, "model");
    const apiKeyKey = credentialSettingKey(provider, "apiKey");
    const endpointKey = credentialSettingKey(provider, "endpoint");

    const storedModel = typeof store[modelKey] === "string" ? store[modelKey] as string : "";
    const selectedModel = storedModel || PROVIDER_PRESETS[provider]?.model || "";
    const contextKey = `${provider}\0${String(store[apiKeyKey] ?? "")}\0${String(store[endpointKey] ?? "")}`;

    const [models, setModels] = useState<ModelInfo[] | null>(() => cachedModels() ?? null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastContext, setLastContext] = useState(contextKey);

    useEffect(() => {
        if (lastContext === contextKey) return;
        setLastContext(contextKey);
        setModels(cachedModels() ?? null);
        setError(null);
    }, [contextKey, lastContext]);

    const detect = async () => {
        setLoading(true);
        setError(null);
        try {
            const found = await detectModels();
            setModels(found);
            if (found.length === 0) setError(t(locale, "settings.models.empty"));
        } catch (failure) {
            setModels(null);
            setError(errorMessage(failure));
        } finally {
            setLoading(false);
        }
    };

    return (
        <SettingsSection
            name={t(locale, "settings.models.displayName")}
            id="smarttranslate-models"
            description={t(locale, "settings.models.description")}
        >
            <div className={cl("model-catalog")}>
                <Button
                    type="button"
                    variant="secondary"
                    disabled={loading}
                    onClick={() => void detect()}
                >
                    {t(locale, loading ? "settings.models.detecting" : "settings.models.detect")}
                </Button>
                {models && models.length > 0
                    ? (
                        <Select
                            placeholder={t(locale, "settings.models.placeholder")}
                            options={models.map(model => ({
                                label: modelLabel(model),
                                value: model.id,
                                default: model.id === selectedModel
                            }))}
                            closeOnSelect={true}
                            select={value => {
                                (settings.store as unknown as Record<string, string>)[modelKey] = value;
                            }}
                            isSelected={value => value === selectedModel}
                            serialize={value => value}
                        />
                    )
                    : null}
                {error ? <span className={cl("warning")}>{error}</span> : null}
            </div>
        </SettingsSection>
    );
}
