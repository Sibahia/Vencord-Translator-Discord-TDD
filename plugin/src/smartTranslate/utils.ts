/*
 * SmartTranslate — Vencord-facing orchestration.
 * GPL-3.0-or-later.
 *
 * Everything here touches Discord state or the renderer. Pure logic lives in
 * core/ and providers/ and is injected into this module.
 */

import { classNameFactory } from "@utils/css";
import { PluginNative } from "@utils/types";
import { MessageStore, SelectedChannelStore, showToast, UserStore } from "@webpack/common";

import {
    clampHistoryLimit,
    createAttemptedStore,
    createDismissalStore,
    createIncomingTracker,
    selectHistoryBatch
} from "./core/autoTranslate";
import { createCache } from "./core/cache";
import { messageContent, selectContext } from "./core/context";
import { translate as runTranslation } from "./core/engine";
import { toTranslationError, userMessageFor } from "./core/errors";
import { resolveLocale, t, type Locale, type MessageKey } from "./core/i18n";
import { targetLanguageFor } from "./core/languages";
import { createRequestScheduler } from "./core/scheduler";
import { createTranslationStore } from "./core/store";
import type { ContextEntry, MessageLike, TokenUsage, TranslationValue } from "./core/types";
import { recordDailyUsage, type UsageStore } from "./core/usage";
import type { FetchLike } from "./providers";
import { createProviderClientCache } from "./providers/clientCache";
import {
    activeProviderSettings,
    migrateLegacyCredentials,
    type CredentialStore
} from "./providers/credentials";
import { createModelCatalog } from "./providers/models";
import { probeProvider } from "./providers/probe";
import { settings } from "./settings";

export const cl = classNameFactory("vc-st-");

/** Discord `Message` and the pre-send `MessageObject` both satisfy this. */
export type TranslateTarget = MessageLike & { id: string; channel_id: string; };

const cache = createCache<TranslationValue>();
const scheduler = createRequestScheduler();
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

const providerClients = createProviderClientCache({ fetch: nativeFetch as FetchLike });
const modelCatalog = createModelCatalog({ fetch: nativeFetch as FetchLike });

function recordUsage(usage: TokenUsage): void {
    recordDailyUsage(settings.store as unknown as UsageStore, usage, new Date());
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
    const { client, namespace } = providerClients.get(providerSettings());

    const context: ContextEntry[] = settings.store.includeContext && channelId
        ? selectContext(channelMessages(channelId), targetId, settings.store.contextMessages)
        : [];

    return runTranslation(
        { provider: client, cache, scheduler, onUsage: recordUsage },
        {
            text,
            targetLanguage,
            context,
            namespace
        }
    );
}

const translations = createTranslationStore();
const dismissals = createDismissalStore();
const incomingTracker = createIncomingTracker();
const attemptedMessages = createAttemptedStore();

export const subscribeTranslations = translations.subscribe;
export const getTranslationState = translations.get;

export function syncIncomingTracking(): boolean {
    const enabled = Boolean(settings.store.autoTranslateIncoming);
    incomingTracker.setEnabled(enabled);
    return enabled;
}

/** Captures the channel's current newest message once per enable cycle. */
export function observeIncomingChannel(channelId: string | undefined): void {
    if (!channelId || !syncIncomingTracking()) return;
    incomingTracker.observeChannel(channelId, channelMessages(channelId));
}

export function isNewIncomingMessage(message: TranslateTarget): boolean {
    return incomingTracker.isNewMessage(message);
}

export function isAutoTranslateAttempted(messageId: string): boolean {
    return attemptedMessages.has(messageId);
}

export function warnMissingProviderApiKey(): void {
    if (hasProviderApiKey()) return;
    showToast({ text: tr("toast.missingApiKey"), variant: "critical" });
}

export function setAutoTranslateOutgoing(enabled: boolean): void {
    settings.store.autoTranslate = enabled;
    if (enabled) warnMissingProviderApiKey();
}

export function setAutoTranslateIncoming(enabled: boolean): void {
    settings.store.autoTranslateIncoming = enabled;
    syncIncomingTracking();
    if (enabled) {
        observeIncomingChannel(SelectedChannelStore.getChannelId());
        warnMissingProviderApiKey();
    }
}

/** Keeps the channel baseline in sync when changed from the settings page. */
export function onAutoTranslateIncomingSettingChanged(): void {
    if (!syncIncomingTracking()) return;
    observeIncomingChannel(SelectedChannelStore.getChannelId());
}

export interface AutoTranslatePreferences {
    autoTranslate: boolean;
    autoTranslateIncoming: boolean;
    incomingHistoryLimit: number;
}

export function saveAutoTranslatePreferences(preferences: AutoTranslatePreferences): void {
    settings.store.autoTranslate = preferences.autoTranslate;
    settings.store.autoTranslateIncoming = preferences.autoTranslateIncoming;
    const limit = clampHistoryLimit(preferences.incomingHistoryLimit);
    settings.store.incomingHistoryLimit = limit;

    syncIncomingTracking();
    if (!preferences.autoTranslateIncoming) return;

    const channelId = SelectedChannelStore.getChannelId();
    observeIncomingChannel(channelId);
    if (channelId && limit > 0) translateIncomingHistory(channelId, limit);
    if (preferences.autoTranslate || preferences.autoTranslateIncoming) warnMissingProviderApiKey();
}

function translateIncomingHistory(channelId: string, limit: number): void {
    const targetLanguage = targetLanguageFor("incoming", settings.store);
    const messages = channelMessages(channelId).filter((message): message is TranslateTarget =>
        typeof message.id === "string" && typeof message.channel_id === "string"
    );
    const batch = selectHistoryBatch(messages, {
        currentUserId: UserStore.getCurrentUser()?.id,
        targetLanguage,
        limit,
        getState: (messageId, content) => translations.get(messageId, content, targetLanguage),
        isDismissed: (messageId, content, language) => dismissals.isDismissed(messageId, content, language),
        isAttempted: messageId => attemptedMessages.has(messageId)
    });

    for (const message of batch) {
        attemptedMessages.mark(message.id);
        void translateMessage(message, { silent: true });
    }
}

export function isTranslationDismissed(messageId: string, content: string, targetLanguage: string): boolean {
    return dismissals.isDismissed(messageId, content, targetLanguage);
}

export function clearTranslation(messageId: string): void {
    dismissals.forget(messageId);
    translations.publish(messageId, null);
}

export function dismissTranslation(messageId: string, content: string, targetLanguage: string): void {
    dismissals.dismiss(messageId, content, targetLanguage);
    translations.publish(messageId, null);
}

export function hasProviderApiKey(): boolean {
    return providerSettings().apiKey.trim() !== "";
}

export interface TranslateMessageOptions {
    /** Automatic translations surface errors in the accessory, not as toasts. */
    silent?: boolean;
}

export async function translateMessage(
    message: TranslateTarget,
    options: TranslateMessageOptions = {}
): Promise<void> {
    const text = messageContent(message);
    if (!text) return;

    attemptedMessages.mark(message.id);
    dismissals.forget(message.id);
    const targetLanguage = targetLanguageFor("incoming", settings.store);
    translations.publish(message.id, { status: "loading", content: text, targetLanguage });

    try {
        const value = await translateText(text, targetLanguage, message.id, message.channel_id);
        translations.publish(message.id, { status: "ready", content: text, targetLanguage, value });
    } catch (error) {
        const normalized = toTranslationError(error);
        translations.publish(message.id, { status: "error", content: text, targetLanguage, kind: normalized.kind });
        if (!options.silent) {
            showToast({ text: userMessageFor(normalized.kind, currentLocale()), variant: "critical" });
        }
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

/** Lists chat models for the active provider using the current settings. */
export function detectModels() {
    return modelCatalog.list(providerSettings());
}

/** Previously detected models for the active provider, without a network call. */
export function cachedModels() {
    return modelCatalog.peek(providerSettings());
}

/** One minimal request with the current settings; result is reported by toast. */
export async function testConnection(): Promise<void> {
    try {
        const { client } = providerClients.get(providerSettings());

        await probeProvider(client);
        showToast({ text: tr("toast.connectionOk"), variant: "success" });
    } catch (error) {
        showToast({ text: errorMessage(error), variant: "critical" });
    }
}
