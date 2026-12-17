/*
 * SmartTranslate — quick auto-translation context menu on the chat bar button.
 * GPL-3.0-or-later.
 */

import { ContextMenuApi, Menu } from "@webpack/common";
import type { MouseEvent } from "react";

import { resolveLocale, t } from "../core/i18n";
import { settings } from "../settings";
import {
    setAutoTranslateIncoming,
    setAutoTranslateOutgoing
} from "../utils";
import { openAutoTranslateModal } from "./AutoTranslateModal";

function AutoTranslateContextMenu() {
    const { autoTranslate, autoTranslateIncoming, uiLanguage } = settings.use([
        "autoTranslate",
        "autoTranslateIncoming",
        "uiLanguage"
    ]);
    const locale = resolveLocale(uiLanguage);

    return (
        <Menu.Menu
            navId="smarttranslate-chatbar-menu"
            onClose={ContextMenuApi.closeContextMenu}
        >
            <Menu.MenuCheckboxItem
                id="vc-st-auto-outgoing"
                label={t(locale, "settings.autoTranslate.displayName")}
                checked={Boolean(autoTranslate)}
                action={() => setAutoTranslateOutgoing(!autoTranslate)}
            />
            <Menu.MenuCheckboxItem
                id="vc-st-auto-incoming"
                label={t(locale, "settings.autoTranslateIncoming.displayName")}
                checked={Boolean(autoTranslateIncoming)}
                action={() => setAutoTranslateIncoming(!autoTranslateIncoming)}
            />
            <Menu.MenuSeparator />
            <Menu.MenuItem
                id="vc-st-open-options"
                label={t(locale, "menu.openOptions")}
                action={() => {
                    ContextMenuApi.closeContextMenu();
                    openAutoTranslateModal();
                }}
            />
        </Menu.Menu>
    );
}

export function openAutoTranslateContextMenu(event: MouseEvent): void {
    event.preventDefault();
    ContextMenuApi.openContextMenu(event, () => <AutoTranslateContextMenu />);
}
