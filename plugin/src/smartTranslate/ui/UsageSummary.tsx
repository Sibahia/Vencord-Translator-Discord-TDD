/*
 * SmartTranslate — daily token counter and selected model limits.
 * GPL-3.0-or-later.
 */

import { SettingsSection } from "@components/settings/tabs/plugins/components/Common";
import { useEffect, useState } from "@webpack/common";

import { resolveLocale, t } from "../core/i18n";
import { readDailyUsage, type UsageStore } from "../core/usage";
import { PROVIDER_PRESETS, type ProviderId } from "../providers";
import { credentialSettingKey, type CredentialStore } from "../providers/credentials";
import { settings } from "../settings";
import { cachedModels, cl } from "../utils";

type SummaryStore = CredentialStore & UsageStore & { uiLanguage?: unknown; };

export function UsageSummary() {
    const [, bump] = useState(0);
    const store = settings.use() as unknown as SummaryStore;
    const locale = resolveLocale(store.uiLanguage);

    useEffect(() => {
        const timer = setInterval(() => bump(version => version + 1), 60_000);
        return () => clearInterval(timer);
    }, []);

    const usage = readDailyUsage(store, new Date());
    const provider = (typeof store.provider === "string" ? store.provider : "groq") as ProviderId;
    const storedModel = store[credentialSettingKey(provider, "model")];
    const selectedModel = typeof storedModel === "string" && storedModel
        ? storedModel
        : PROVIDER_PRESETS[provider]?.model ?? "";

    const model = cachedModels()?.find(entry => entry.id === selectedModel);
    const format = (value: number) => new Intl.NumberFormat(locale).format(value);
    const limitParts: string[] = [];
    if (model?.contextWindow) {
        limitParts.push(t(locale, "settings.usage.context", { tokens: format(model.contextWindow) }));
    }
    if (model?.maxOutputTokens) {
        limitParts.push(t(locale, "settings.usage.output", { tokens: format(model.maxOutputTokens) }));
    }

    return (
        <SettingsSection
            name={t(locale, "settings.usage.displayName")}
            id="smarttranslate-usage"
            description={t(locale, "settings.usage.description")}
        >
            <div className={cl("usage")}>
                <span>
                    {t(locale, "settings.usage.today", {
                        total: format(usage.totalTokens),
                        input: format(usage.inputTokens),
                        output: format(usage.outputTokens)
                    })}
                </span>
                <span className={cl("usage-limits")}>
                    {limitParts.length > 0
                        ? t(locale, "settings.usage.limits", { limits: limitParts.join(" · ") })
                        : t(locale, "settings.usage.limitsUnknown")}
                </span>
            </div>
        </SettingsSection>
    );
}
