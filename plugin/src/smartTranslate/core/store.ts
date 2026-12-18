/*
 * SmartTranslate — per-message translation state.
 *
 * Pure in-memory store: no React, no Vencord, no DOM. The UI subscribes per
 * message and re-reads; the content and target-language gates hide stale
 * translations.
 */

import type { TranslationErrorKind } from "./errors";
import type { TranslationValue } from "./types";

export type TranslationState =
    | { status: "loading"; content: string; targetLanguage: string; }
    | { status: "ready"; content: string; targetLanguage: string; value: TranslationValue; }
    | { status: "error"; content: string; targetLanguage: string; kind: TranslationErrorKind; };

export interface TranslationStore {
    /** Stores `state`, or forgets the message when `state` is `null`. */
    publish(messageId: string, state: TranslationState | null): void;
    /**
     * Returns the entry only when it was produced for the same message content
     * and, when provided, the same target language.
     */
    get(messageId: string, content: string, targetLanguage?: string): TranslationState | undefined;
    /** Subscribes to publishes and clears for one message id only. */
    subscribe(messageId: string, listener: () => void): () => void;
}

export function createTranslationStore(): TranslationStore {
    const states = new Map<string, TranslationState>();
    const listeners = new Map<string, Set<() => void>>();

    return {
        publish(messageId, state) {
            if (state) states.set(messageId, state);
            else states.delete(messageId);

            // Snapshot: a listener may unsubscribe during the notification.
            for (const listener of Array.from(listeners.get(messageId) ?? [])) listener();
        },

        get(messageId, content, targetLanguage) {
            const state = states.get(messageId);
            if (state?.content !== content) return undefined;
            if (targetLanguage !== undefined && state.targetLanguage !== targetLanguage) return undefined;
            return state;
        },

        subscribe(messageId, listener) {
            let messageListeners = listeners.get(messageId);
            if (!messageListeners) {
                messageListeners = new Set();
                listeners.set(messageId, messageListeners);
            }
            messageListeners.add(listener);

            return () => {
                messageListeners.delete(listener);
                if (messageListeners.size === 0) listeners.delete(messageId);
            };
        }
    };
}
