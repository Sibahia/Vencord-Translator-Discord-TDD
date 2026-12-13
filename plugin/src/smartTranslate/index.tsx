/*
 * SmartTranslate — Vencord plugin entry point.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import "./styles.css";

import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import definePlugin from "@utils/types";
import type { Message } from "@vencord/discord-types";
import { Menu } from "@webpack/common";

import { messageContent } from "./core/context";
import { settings } from "./settings";
import { SmartTranslateChatBarButton, SmartTranslateIcon } from "./ui/ChatBarButton";
import { TranslationAccessory } from "./ui/TranslationAccessory";
import { translateMessage, translateOutgoing, translateSelection } from "./utils";

const messageCtxPatch: NavContextMenuPatchCallback = (children, { message }: { message: Message; }) => {
    const selection = document.getSelection()?.toString().trim();
    const content = selection || messageContent(message);
    if (!content) return;

    const group = findGroupChildrenByChildId("copy-text", children);
    if (!group) return;

    const index = group.findIndex(child => child?.props?.id === "copy-text");
    group.splice(index + 1, 0, (
        <Menu.MenuItem
            id="smarttranslate-message"
            label={selection ? "Translate selection" : "Translate with SmartTranslate"}
            icon={SmartTranslateIcon}
            action={() => {
                if (selection) void translateSelection(selection);
                else void translateMessage(message);
            }}
        />
    ));
};

export default definePlugin({
    name: "SmartTranslate",
    description: "Context-aware translation through any OpenAI-compatible endpoint.",
    tags: ["Chat", "Utility"],
    authors: [{ name: "Sibahia", id: 0n }],
    settings,

    contextMenus: {
        message: messageCtxPatch
    },

    renderMessageAccessory: props =>
        props.isMessageSnapshot
            ? null
            : <TranslationAccessory message={props.message} />,

    messagePopoverButton: {
        icon: SmartTranslateIcon,
        render(message: Message) {
            if (!messageContent(message)) return null;

            return {
                label: "Translate",
                icon: SmartTranslateIcon,
                onClick: () => void translateMessage(message)
            };
        }
    },

    chatBarButton: {
        icon: SmartTranslateIcon,
        render: SmartTranslateChatBarButton
    },

    async onBeforeMessageSend(channelId, message) {
        if (!settings.store.autoTranslate) return;
        if (!message.content) return;

        const translated = await translateOutgoing(message.content, channelId);
        if (translated) message.content = translated;
    }
});
