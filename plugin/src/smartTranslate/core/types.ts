/*
 * SmartTranslate — structural contracts shared by core, providers and UI.
 * No runtime dependencies: Discord message objects satisfy these shapes.
 */

/** Structural view of a Discord message. Vencord's `Message` satisfies it. */
export interface MessageLike {
    id?: string;
    channel_id?: string;
    content?: string;
    author?: {
        id?: string;
        username?: string;
        globalName?: string | null;
    } | null;
    messageSnapshots?: Array<{ message?: { content?: string } | null }> | null;
    embeds?: Array<{ type?: string; rawDescription?: string }> | null;
}

/** One context line, already reduced to `author` + `content`. */
export interface ContextEntry {
    author: string;
    content: string;
}

/** Minimal abort signal shape, so `core/` does not depend on DOM lib types. */
export interface AbortSignalLike {
    readonly aborted: boolean;
    readonly reason?: unknown;
}

export interface TokenUsage {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
}

export interface ChatCompletionResult {
    content: string;
    /** Present when the provider reports token accounting. */
    usage?: TokenUsage;
}

/** Provider call. Implementations must not log `system` or `user`. */
export type ChatCompletionClient = (request: {
    system: string;
    user: string;
    signal?: AbortSignalLike;
}) => Promise<ChatCompletionResult>;

/** Result of a successful translation. */
export interface TranslationValue {
    translation: string;
    /** Human-readable source language, or `null` when the model omitted it. */
    sourceLanguage: string | null;
    cached: boolean;
    /** Original values whose placeholder the model dropped; callers must surface this. */
    missingPlaceholders?: string[];
}
