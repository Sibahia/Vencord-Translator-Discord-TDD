/*
 * SmartTranslate — per-message translation state.
 *
 * Pure in-memory store: no React, no Vencord, no DOM. The UI subscribes and
 * re-reads; the content gate hides translations of edited message text.
 */

import type { TranslationErrorKind } from "./errors";
import type { TranslationValue } from "./types";

export type TranslationState =
    | { status: "loading"; content: string; }
    | { status: "ready"; content: string; value: TranslationValue; }
    | { status: "error"; content: string; kind: TranslationErrorKind; };

export interface TranslationStore {
    /** Stores `state`, or forgets the message when `state` is `null`. */
    publish(messageId: string, state: TranslationState | null): void;
    /** Returns the entry only when it was produced for the same message content. */
    get(messageId: string, content: string): TranslationState | undefined;
    subscribe(listener: () => void): () => void;
}

export function createTranslationStore(): TranslationStore {
    const states = new Map<string, TranslationState>();
    const listeners = new Set<() => void>();

    return {
        publish(messageId, state) {
            if (state) states.set(messageId, state);
            else states.delete(messageId);

            // Snapshot: a listener may unsubscribe during the notification.
            for (const listener of Array.from(listeners)) listener();
        },

        get(messageId, content) {
            const state = states.get(messageId);
            return state?.content === content ? state : undefined;
        },

        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        }
    };
}
