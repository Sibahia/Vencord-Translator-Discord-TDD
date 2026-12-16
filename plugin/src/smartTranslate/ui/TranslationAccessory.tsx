/*
 * SmartTranslate — inline translation under a message.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import type { Message } from "@vencord/discord-types";
import { Parser, useEffect, useState } from "@webpack/common";

import { messageContent } from "../core/context";
import { userMessageFor } from "../core/errors";
import { resolveLocale, t } from "../core/i18n";
import { languageFlag, languageLabel } from "../core/languages";
import { settings } from "../settings";

import {
    cl,
    clearTranslation,
    getTranslationState,
    retryTranslation,
    subscribeTranslations
} from "../utils";
import { SmartTranslateIcon } from "./ChatBarButton";

export function TranslationAccessory({ message }: { message: Message; }) {
    const [, bump] = useState(0);
    const [showOriginal, setShowOriginal] = useState(false);
    const { uiLanguage, targetLanguage } = settings.use(["uiLanguage", "targetLanguage"]);

    useEffect(() => subscribeTranslations(() => bump(version => version + 1)), []);

    const locale = resolveLocale(uiLanguage);
    const state = getTranslationState(message.id, messageContent(message), targetLanguage);
    if (!state) return null;

    const dismiss = (
        <button className={cl("badge", "badge-interactive")} onClick={() => clearTranslation(message.id)}>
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
                ? <span className={cl("original")}>{Parser.parse(messageContent(message))}</span>
                : null}
        </span>
    );
}
