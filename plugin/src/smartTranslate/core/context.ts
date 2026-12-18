/*
 * SmartTranslate — Discord message content extraction.
 * Pure TypeScript: no Vencord, React or DOM imports.
 */

import type { MessageLike } from "./types";

/** Discord message content, including snapshots and automod descriptions. */
export function messageContent(message: MessageLike): string {
    if (message.content) return message.content;

    const snapshot = message.messageSnapshots?.[0]?.message?.content;
    if (snapshot) return snapshot;

    const automod = message.embeds?.find(embed => embed.type === "auto_moderation_message");
    return automod?.rawDescription ?? "";
}
