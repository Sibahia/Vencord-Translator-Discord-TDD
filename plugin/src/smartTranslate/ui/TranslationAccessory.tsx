/*
 * SmartTranslate — inline translation under a message.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import type { Message } from "@vencord/discord-types";
import { classes } from "@utils/misc";
import { findCssClassesLazy } from "@webpack";
import { Parser, UserStore, useEffect, useMemo, useState } from "@webpack/common";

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

const MarkupClasses = findCssClassesLazy("markup", "codeContainer");
const MessageContentClasses = findCssClassesLazy("messageContent", "markupRtl");

export function TranslationAccessory({ message }: { message: Message; }) {
    const [, bump] = useState(0);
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

    useEffect(
        () => subscribeTranslations(message.id, () => bump(version => version + 1)),
        [message.id]
    );

    const locale = resolveLocale(uiLanguage);
    const content = messageContent(message);
    const state = getTranslationState(message.id, content, targetLanguage);
    const translation = state?.status === "ready" ? state.value.translation : null;
    const parsedTranslation = useMemo(
        () => translation === null
            ? null
            : Parser.parse(translation, true, {
                channelId: message.channel_id,
                allowHeading: true,
                allowList: true,
                allowLinks: true,
                allowEmojiLinks: true
            }),
        [translation, message.channel_id]
    );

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
            <div className={cl("accessory")} role="status" aria-live="polite" aria-busy="true">
                <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
                <div className={cl("content")}>
                    <span>{t(locale, "accessory.translating")}</span>
                </div>
            </div>
        );
    }

    if (state.status === "error") {
        return (
            <div className={cl("accessory", "accessory-error")} role="alert" aria-live="assertive" aria-busy="false">
                <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
                <div className={cl("content")}>
                    <span>{userMessageFor(state.kind, locale)}</span>
                    <div className={cl("meta")}>
                        <button
                            className={cl("badge", "badge-interactive")}
                            onClick={() => void retryTranslation(message)}
                        >
                            {t(locale, "accessory.retry")}
                        </button>
                        {dismiss}
                    </div>
                </div>
            </div>
        );
    }

    const { sourceLanguage, missingPlaceholders } = state.value;
    const source = sourceLanguage ? languageLabel(sourceLanguage, locale) : null;
    const displaySource = source && locale === "es" ? source.toLocaleLowerCase(locale) : source;
    const flag = sourceLanguage ? languageFlag(sourceLanguage) : null;

    return (
        <div className={cl("accessory")} role="status" aria-live="polite" aria-busy="false">
            <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
            <div className={cl("content")}>
                <div className={classes(
                    cl("translation"),
                    MarkupClasses.markup,
                    MessageContentClasses.messageContent
                )}>{parsedTranslation}</div>
                {missingPlaceholders?.length
                    ? (
                        <span className={cl("warning")}>
                            {t(locale, "accessory.missingPlaceholders")}
                        </span>
                    )
                    : null}
                <div className={cl("meta")}>
                    <span className={cl("badge", "badge-muted")}>
                        {flag ? <span aria-hidden="true">{flag}</span> : null}
                        {displaySource
                            ? t(locale, "accessory.translatedFrom", { language: displaySource })
                            : t(locale, "accessory.translated")}
                    </span>
                    {dismiss}
                </div>
            </div>
        </div>
    );
}
