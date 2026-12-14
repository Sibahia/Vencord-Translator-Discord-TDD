/*
 * SmartTranslate — inline translation under a message.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import type { Message } from "@vencord/discord-types";
import { Parser, useEffect, useState } from "@webpack/common";

import { messageContent } from "../core/context";

import {
    cl,
    clearTranslation,
    getTranslationState,
    retryTranslation,
    subscribeTranslations,
    userMessageFor
} from "../utils";
import { SmartTranslateIcon } from "./ChatBarButton";

export function TranslationAccessory({ message }: { message: Message; }) {
    const [, bump] = useState(0);
    const [showOriginal, setShowOriginal] = useState(false);

    useEffect(() => subscribeTranslations(() => bump(version => version + 1)), []);

    const state = getTranslationState(message.id, messageContent(message));
    if (!state) return null;

    const dismiss = (
        <button className={cl("link-button")} onClick={() => clearTranslation(message.id)}>
            Dismiss
        </button>
    );

    if (state.status === "loading") {
        return (
            <span className={cl("accessory")}>
                <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
                Translating…
            </span>
        );
    }

    if (state.status === "error") {
        return (
            <span className={cl("accessory", "accessory-error")}>
                <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
                {userMessageFor(state.kind)}{" "}
                <button
                    className={cl("link-button")}
                    onClick={() => void retryTranslation(message)}
                >
                    Retry
                </button>{" "}
                {dismiss}
            </span>
        );
    }

    const { translation, sourceLanguage, missingPlaceholders } = state.value;

    return (
        <span className={cl("accessory")}>
            <SmartTranslateIcon width={16} height={16} className={cl("accessory-icon")} />
            {Parser.parse(translation)}
            <span className={cl("meta")}>
                {sourceLanguage ? `translated from ${sourceLanguage}` : "translated"}
                {" · "}
                <button
                    className={cl("link-button")}
                    onClick={() => setShowOriginal(previous => !previous)}
                >
                    {showOriginal ? "Hide original" : "Original"}
                </button>
                {" · "}
                {dismiss}
            </span>
            {missingPlaceholders?.length
                ? (
                    <span className={cl("warning")}>
                        Some mentions or links could not be restored.
                    </span>
                )
                : null}
            {showOriginal
                ? <span className={cl("original")}>{Parser.parse(messageContent(message))}</span>
                : null}
        </span>
    );
}
