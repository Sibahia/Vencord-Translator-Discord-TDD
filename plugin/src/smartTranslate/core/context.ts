/*
 * SmartTranslate — context selection.
 * Context is untrusted data: it is bounded, truncated and never interpreted.
 */

import type { ContextEntry, MessageLike } from "./types";

export const MAX_CONTEXT_MESSAGES = 8;
export const MAX_CONTEXT_CHARS = 200;

/** Discord message content, including snapshots and automod descriptions. */
export function messageContent(message: MessageLike): string {
    if (message.content) return message.content;

    const snapshot = message.messageSnapshots?.[0]?.message?.content;
    if (snapshot) return snapshot;

    const automod = message.embeds?.find(embed => embed.type === "auto_moderation_message");
    return automod?.rawDescription ?? "";
}

function authorName(message: MessageLike): string {
    return message.author?.globalName || message.author?.username || "unknown";
}

function truncate(content: string): string {
    const trimmed = content.trim();
    return trimmed.length <= MAX_CONTEXT_CHARS
        ? trimmed
        : `${trimmed.slice(0, MAX_CONTEXT_CHARS - 1)}…`;
}

/**
 * Messages older than the target, nearest last. Empty content is dropped and
 * `limit` is clamped to the supported range.
 */
export function selectContext(
    messages: readonly MessageLike[],
    targetId: string | undefined,
    limit: number = MAX_CONTEXT_MESSAGES
): ContextEntry[] {
    const clamped = Math.max(1, Math.min(MAX_CONTEXT_MESSAGES, Math.trunc(limit)));
    const targetIndex = targetId === undefined
        ? -1
        : messages.findIndex(message => message.id === targetId);

    const candidates = targetIndex === -1 ? messages : messages.slice(0, targetIndex);
    const entries: ContextEntry[] = [];

    for (let index = candidates.length - 1; index >= 0 && entries.length < clamped; index--) {
        const message = candidates[index];
        if (!message) continue;
        const content = truncate(messageContent(message));
        if (!content) continue;
        entries.unshift({ author: authorName(message), content });
    }

    return entries;
}
