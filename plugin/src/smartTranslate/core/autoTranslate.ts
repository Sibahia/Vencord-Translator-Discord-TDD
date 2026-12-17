/*
 * SmartTranslate — automatic incoming translation guards and history limits.
 * Pure TypeScript: own messages, dismissed messages, existing states, attempted
 * messages and unobserved channel history never trigger an automatic request.
 */

import { messageContent } from "./context";
import type { TranslationState } from "./store";
import type { MessageLike } from "./types";

export const MAX_HISTORY_MESSAGES = 20;
export const HISTORY_LIMIT_OPTIONS = [0, 5, 10, 15, 20] as const;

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
    attempted?: boolean;
    incomingNew?: boolean;
}

export function shouldAutoTranslate(check: AutoTranslateCheck): boolean {
    if (!check.enabled || !check.hasApiKey || check.own) return false;
    if (!check.content.trim()) return false;
    if (check.targetLanguage.trim() === "") return false;
    if (check.state) return false;
    if (check.attempted || check.incomingNew === false) return false;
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

export interface AttemptedStore {
    mark(messageId: string): void;
    has(messageId: string): boolean;
}

export function createAttemptedStore(): AttemptedStore {
    const attempted = new Set<string>();

    return {
        mark(messageId) {
            attempted.add(messageId);
        },
        has(messageId) {
            return attempted.has(messageId);
        }
    };
}

export interface IncomingTracker {
    setEnabled(enabled: boolean): void;
    observeChannel(channelId: string, messages: readonly MessageLike[]): void;
    isNewMessage(message: MessageLike): boolean;
}

function numericId(id: string | undefined): bigint | undefined {
    if (!id) return undefined;
    try {
        return BigInt(id);
    } catch {
        return undefined;
    }
}

/**
 * Tracks each observed channel's newest known message at observation time.
 * Older history loaded later, or messages already present when a channel is
 * observed, stay below the baseline; only newer arrivals are eligible.
 */
export function createIncomingTracker(): IncomingTracker {
    let enabled = false;
    const baselines = new Map<string, bigint>();

    return {
        setEnabled(next) {
            if (enabled === next) return;
            enabled = next;
            baselines.clear();
        },

        observeChannel(channelId, messages) {
            if (!enabled || baselines.has(channelId)) return;

            let newest = 0n;
            for (const message of messages) {
                const id = numericId(message.id);
                if (id !== undefined && id > newest) newest = id;
            }
            baselines.set(channelId, newest);
        },

        isNewMessage(message) {
            if (!enabled || !message.channel_id) return false;
            const baseline = baselines.get(message.channel_id);
            const id = numericId(message.id);
            if (baseline === undefined || id === undefined) return false;
            return id > baseline;
        }
    };
}

export function clampHistoryLimit(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(MAX_HISTORY_MESSAGES, Math.trunc(value)));
}

export interface HistorySelectionOptions {
    currentUserId: string | undefined;
    targetLanguage: string;
    limit: number;
    getState(messageId: string, content: string): TranslationState | undefined;
    isDismissed(messageId: string, content: string, targetLanguage: string): boolean;
    isAttempted(messageId: string): boolean;
}

export type HistoryMessage = MessageLike & { id: string; };

/** Picks the newest eligible messages, returned in chronological order. */
export function selectHistoryBatch<T extends HistoryMessage>(
    messages: readonly T[],
    options: HistorySelectionOptions
): T[] {
    const limit = clampHistoryLimit(options.limit);
    if (limit === 0 || options.targetLanguage.trim() === "") return [];

    const selected: T[] = [];
    for (let index = messages.length - 1; index >= 0 && selected.length < limit; index--) {
        const message = messages[index];
        if (!message?.id || isOwnMessage(message, options.currentUserId)) continue;

        const content = messageContent(message);
        if (!content.trim()) continue;
        if (options.getState(message.id, content)) continue;
        if (options.isDismissed(message.id, content, options.targetLanguage)) continue;
        if (options.isAttempted(message.id)) continue;

        selected.push(message);
    }

    return selected.reverse();
}
