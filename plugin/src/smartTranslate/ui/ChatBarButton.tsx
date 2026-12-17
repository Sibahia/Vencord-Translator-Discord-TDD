/*
 * SmartTranslate — icon and chat bar button.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { classes } from "@utils/misc";
import { IconComponent } from "@utils/types";
import { showToast } from "@webpack/common";

import { resolveLocale, t } from "../core/i18n";
import { languageLabel } from "../core/languages";
import { activeProviderSettings, type CredentialStore } from "../providers/credentials";
import { settings } from "../settings";
import { cl } from "../utils";

export const SmartTranslateIcon: IconComponent = ({ height = 20, width = 20, className }) => (
    <svg
        viewBox="0 96 960 960"
        height={height}
        width={width}
        className={classes(cl("icon"), className)}
    >
        <path
            fill="currentColor"
            d="m475 976 181-480h82l186 480h-87l-41-126H604l-47 126h-82Zm151-196h142l-70-194h-2l-70 194Zm-466 76-55-55 204-204q-38-44-67.5-88.5T190 416h87q17 33 37.5 62.5T361 539q45-47 75-97.5T487 336H40v-80h280v-80h80v80h280v80H567q-22 69-58.5 135.5T419 598l98 99-30 81-127-122-200 200Z"
        />
    </svg>
);

export const SmartTranslateChatBarButton: ChatBarButtonFactory = ({ isMainChat }) => {
    const { autoTranslateIncoming, uiLanguage, targetLanguage } = settings.use([
        "autoTranslateIncoming",
        "uiLanguage",
        "targetLanguage"
    ]);

    if (!isMainChat) return null;

    const locale = resolveLocale(uiLanguage);
    const target = languageLabel(targetLanguage, locale);

    return (
        <ChatBarButton
            tooltip={t(locale, autoTranslateIncoming ? "chatButton.tooltipOn" : "chatButton.tooltipOff", {
                language: target
            })}
            onClick={() => {
                settings.store.autoTranslateIncoming = !autoTranslateIncoming;

                if (!activeProviderSettings(settings.store as unknown as CredentialStore).apiKey) {
                    showToast({
                        text: t(locale, "toast.missingApiKey"),
                        variant: "critical"
                    });
                }
            }}
            buttonProps={{
                // Do not pass onMouseLeave here: it would override Vencord's Tooltip handler.
                onMouseMove: event => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    event.currentTarget.style.setProperty("--vc-st-mouse-x", `${event.clientX - rect.left}px`);
                    event.currentTarget.style.setProperty("--vc-st-mouse-y", `${event.clientY - rect.top}px`);
                }
            }}
        >
            <SmartTranslateIcon className={cl({ "auto-translate": autoTranslateIncoming })} />
            <span aria-hidden="true" className={cl("sparkle", "sparkle-1")}>✦</span>
            <span aria-hidden="true" className={cl("sparkle", "sparkle-2")}>✦</span>
            <span aria-hidden="true" className={cl("sparkle", "sparkle-3")}>✦</span>
        </ChatBarButton>
    );
};
