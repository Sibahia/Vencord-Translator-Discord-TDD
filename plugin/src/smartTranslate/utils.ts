/*
 * SmartTranslate — Vencord-facing orchestration.
 * GPL-3.0-or-later.
 *
 * Everything here touches Discord state or the renderer. Pure logic lives in
 * core/ and providers/ and is injected into this module.
 */

import { classNameFactory } from "@utils/css";
import { PluginNative } from "@utils/types";
import { MessageStore, showToast } from "@webpack/common";

import { createCache } from "./core/cache";
import { messageContent, selectContext } from "./core/context";
import { translate as runTranslation } from "./core/engine";
import { toTranslationError, userMessageFor } from "./core/errors";
import { resolveLocale, t, type Locale, type MessageKey } from "./core/i18n";
import { targetLanguageFor } from "./core/languages";
import { createTranslationStore } from "./core/store";
import type { ContextEntry, MessageLike, TranslationValue } from "./core/types";
import { createProvider, type FetchLike } from "./providers";
import {
    activeProviderSettings,
    migrateLegacyCredentials,
    type CredentialStore
} from "./providers/credentials";
import { probeProvider } from "./providers/probe";
import { settings } from "./settings";

export const cl = classNameFactory("vc-st-");

/** Discord `Message` and the pre-send `MessageObject` both satisfy this. */
export type TranslateTarget = MessageLike & { id: string; channel_id: string; };

const cache = createCache<TranslationValue>();
const Native = VencordNative.pluginHelpers.SmartTranslate as PluginNative<typeof import("./native")>;

export function currentLocale(): Locale {
    return resolveLocale(settings.store.uiLanguage);
}

export function tr(key: MessageKey, vars?: Record<string, string | number>): string {
    return t(currentLocale(), key, vars);
}

export function errorMessage(error: unknown): string {
    const normalized = toTranslationError(error);
    return userMessageFor(normalized.kind, currentLocale());
}

/** Moves legacy global credentials to the active provider once, on plugin start. */
export function migrateLegacyProviderSettings(): boolean {
    return migrateLegacyCredentials(settings.store as unknown as CredentialStore);
}

function providerSettings() {
    return activeProviderSettings(settings.store as unknown as CredentialStore);
}

function nativeFetch(url: string, init: Parameters<FetchLike>[1]) {
    if (IS_WEB) {
        // The browser cannot read the response when the provider omits CORS headers.
        return fetch(url, init as unknown as RequestInit) as unknown as ReturnType<FetchLike>;
    }

    return Native.request({
        url,
        method: init.method,
        headers: init.headers,
        body: init.body,
        timeoutMs: 30_000
    }).then(result => {
        if (result.error) {
            const error = new Error("Native request failed");
            error.name = result.error;
            throw error;
        }

        return {
            ok: result.status >= 200 && result.status < 300,
            status: result.status,
            headers: {
                get: (name: string) => name.toLowerCase() === "retry-after" ? result.retryAfter : null
            },
            text: async () => result.body,
            json: async () => JSON.parse(result.body)
        };
    });
}

function channelMessages(channelId: string): MessageLike[] {
    // ChannelMessages is a Collection: `_array` is its stable iteration order.
    const messages = MessageStore.getMessages(channelId) as unknown as { _array?: MessageLike[] } | undefined;
    return messages?._array ?? [];
}

async function translateText(
    text: string,
    targetLanguage: string,
    targetId?: string,
    channelId?: string
): Promise<TranslationValue> {
    const { client, namespace } = createProvider(providerSettings(), { fetch: nativeFetch as FetchLike });

    const context: ContextEntry[] = settings.store.includeContext && channelId
        ? selectContext(channelMessages(channelId), targetId, settings.store.contextMessages)
        : [];

    return runTranslation(
        { provider: client, cache },
        {
            text,
            targetLanguage,
            context,
            namespace
        }
    );
}

const translations = createTranslationStore();

export const subscribeTranslations = translations.subscribe;
export const getTranslationState = translations.get;

export function clearTranslation(messageId: string): void {
    translations.publish(messageId, null);
}

export async function translateMessage(
    message: TranslateTarget
): Promise<void> {
    const text = messageContent(message);
    if (!text) return;

    const targetLanguage = targetLanguageFor("incoming", settings.store);
    translations.publish(message.id, { status: "loading", content: text, targetLanguage });

    try {
        const value = await translateText(text, targetLanguage, message.id, message.channel_id);
        translations.publish(message.id, { status: "ready", content: text, targetLanguage, value });
    } catch (error) {
        const normalized = toTranslationError(error);
        translations.publish(message.id, { status: "error", content: text, targetLanguage, kind: normalized.kind });
        showToast({ text: userMessageFor(normalized.kind, currentLocale()), variant: "critical" });
    }
}

/** Re-runs a translation after a failure and replaces the stored state. */
export function retryTranslation(message: TranslateTarget): Promise<void> {
    return translateMessage(message);
}

/** Returns `null` when the translation failed; the caller keeps the original text. */
export async function translateOutgoing(text: string, channelId: string): Promise<string | null> {
    if (!text.trim()) return null;

    try {
        const targetLanguage = targetLanguageFor("outgoing", settings.store);
        const value = await translateText(text, targetLanguage, undefined, channelId);
        return value.translation;
    } catch (error) {
        showToast({ text: errorMessage(error), variant: "critical" });
        return null;
    }
}

export async function translateSelection(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) return;

    try {
        const targetLanguage = targetLanguageFor("incoming", settings.store);
        const value = await translateText(trimmed, targetLanguage);
        showToast({ text: value.translation, variant: "success" });
    } catch (error) {
        showToast({ text: errorMessage(error), variant: "critical" });
    }
}

/** One minimal request with the current settings; result is reported by toast. */
export async function testConnection(): Promise<void> {
    try {
        const { client } = createProvider(providerSettings(), { fetch: nativeFetch as FetchLike });

        await probeProvider(client);
        showToast({ text: tr("toast.connectionOk"), variant: "success" });
    } catch (error) {
        showToast({ text: errorMessage(error), variant: "critical" });
    }
}
