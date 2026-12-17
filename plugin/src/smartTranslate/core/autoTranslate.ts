/*
 * SmartTranslate — automatic incoming translation guards.
 * Pure TypeScript: own messages, dismissed messages, existing states and failed
 * attempts never trigger another automatic request.
 */

import type { TranslationState } from "./store";
import type { MessageLike } from "./types";

export function isOwnMessage(message: MessageLike, currentUserId: string | undefined): boolean {
    return Boolean(currentUserId && message.author?.id === currentUserId);
}

export interface AutoTranslateCheck {
    enabled: boolean;
    hasApiKey: boolean;
    own: boolean;
    content: string;
    targetLanguage: string;
    state?: TranslationState;
    dismissed: boolean;
}

export function shouldAutoTranslate(check: AutoTranslateCheck): boolean {
    if (!check.enabled || !check.hasApiKey || check.own) return false;
    if (!check.content.trim()) return false;
    if (check.targetLanguage.trim() === "") return false;
    if (check.state) return false;
    return !check.dismissed;
}

export interface DismissalStore {
    dismiss(messageId: string, content: string, targetLanguage: string): void;
    isDismissed(messageId: string, content: string, targetLanguage: string): boolean;
    forget(messageId: string): void;
}

interface Dismissal {
    content: string;
    targetLanguage: string;
}

export function createDismissalStore(): DismissalStore {
    const entries = new Map<string, Dismissal>();

    return {
        dismiss(messageId, content, targetLanguage) {
            entries.set(messageId, { content, targetLanguage });
        },
        isDismissed(messageId, content, targetLanguage) {
            const entry = entries.get(messageId);
            return entry?.content === content && entry.targetLanguage === targetLanguage;
        },
        forget(messageId) {
            entries.delete(messageId);
        }
    };
}
