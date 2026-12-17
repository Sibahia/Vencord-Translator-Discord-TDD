/*
 * SmartTranslate — inline translation under a message.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import type { Message } from "@vencord/discord-types";
import { Parser, UserStore, useEffect, useState } from "@webpack/common";

import { isOwnMessage, shouldAutoTranslate } from "../core/autoTranslate";
import { messageContent } from "../core/context";
import { userMessageFor } from "../core/errors";
import { resolveLocale, t } from "../core/i18n";
import { languageFlag, languageLabel } from "../core/languages";
import { settings } from "../settings";

import {
    cl,
    dismissTranslation,
    getTranslationState,
    hasProviderApiKey,
    isAutoTranslateAttempted,
    isNewIncomingMessage,
    isTranslationDismissed,
    observeIncomingChannel,
    retryTranslation,
    subscribeTranslations,
    syncIncomingTracking,
    translateMessage
} from "../utils";
import { SmartTranslateIcon } from "./ChatBarButton";

export function TranslationAccessory({ message }: { message: Message; }) {
    const [, bump] = useState(0);
    const [showOriginal, setShowOriginal] = useState(false);
    const {
        uiLanguage,
        targetLanguage,
        autoTranslateIncoming,
        provider,
        groqApiKey,
        geminiApiKey,
        openrouterApiKey,
        customApiKey
    } = settings.use([
        "uiLanguage",
        "targetLanguage",
        "autoTranslateIncoming",
        "provider",
        "groqApiKey",
        "geminiApiKey",
        "openrouterApiKey",
        "customApiKey"
    ]);

    useEffect(() => subscribeTranslations(() => bump(version => version + 1)), []);

    const locale = resolveLocale(uiLanguage);
    const content = messageContent(message);
    const state = getTranslationState(message.id, content, targetLanguage);

    useEffect(() => {
        const enabled = syncIncomingTracking();
        if (enabled) observeIncomingChannel(message.channel_id);

        if (!shouldAutoTranslate({
            enabled,
            hasApiKey: hasProviderApiKey(),
            own: isOwnMessage(message, UserStore.getCurrentUser()?.id),
            content,
            targetLanguage,
            state,
            dismissed: isTranslationDismissed(message.id, content, targetLanguage),
            attempted: isAutoTranslateAttempted(message.id),
            incomingNew: isNewIncomingMessage(message)
        })) return;

        void translateMessage(message, { silent: true });
    }, [
        autoTranslateIncoming,
        content,
        message.id,
        message.channel_id,
        state?.status,
        targetLanguage,
        provider,
        groqApiKey,
        geminiApiKey,
        openrouterApiKey,
        customApiKey
    ]);

    if (!state) return null;

    const dismiss = (
        <button
            className={cl("badge", "badge-interactive")}
            onClick={() => dismissTranslation(message.id, content, targetLanguage)}
        >
            {t(locale, "accessory.dismiss")}
        </button>
    );

    if (state.status === "loading") {
        return (
            <span className={cl("accessory")}>
                <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
                {t(locale, "accessory.translating")}
            </span>
        );
    }

    if (state.status === "error") {
        return (
            <span className={cl("accessory", "accessory-error")}>
                <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
                {userMessageFor(state.kind, locale)}{" "}
                <button
                    className={cl("badge", "badge-interactive")}
                    onClick={() => void retryTranslation(message)}
                >
                    {t(locale, "accessory.retry")}
                </button>{" "}
                {dismiss}
            </span>
        );
    }

    const { translation, sourceLanguage, missingPlaceholders } = state.value;
    const source = sourceLanguage ? languageLabel(sourceLanguage, locale) : null;
    const displaySource = source && locale === "es" ? source.toLocaleLowerCase(locale) : source;
    const flag = sourceLanguage ? languageFlag(sourceLanguage) : null;

    return (
        <span className={cl("accessory")}>
            <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
            {Parser.parse(translation)}
            <span className={cl("meta")}>
                <span className={cl("badge", "badge-muted")}>
                    {flag ? <span aria-hidden="true">{flag}</span> : null}
                    {displaySource
                        ? t(locale, "accessory.translatedFrom", { language: displaySource })
                        : t(locale, "accessory.translated")}
                </span>
                <button
                    className={cl("badge", "badge-interactive")}
                    onClick={() => setShowOriginal(previous => !previous)}
                >
                    {t(locale, showOriginal ? "accessory.hideOriginal" : "accessory.original")}
                </button>
                {dismiss}
            </span>
            {missingPlaceholders?.length
                ? (
                    <span className={cl("warning")}>
                        {t(locale, "accessory.missingPlaceholders")}
                    </span>
                )
                : null}
            {showOriginal
                ? <span className={cl("original")}>{Parser.parse(content)}</span>
                : null}
        </span>
    );
}
