/*
 * SmartTranslate — plugin interface translations.
 * Pure TypeScript: no React, DOM or Vencord imports.
 */

export const SUPPORTED_LOCALES = ["es", "en"] as const;

export type Locale = typeof SUPPORTED_LOCALES[number];

const EN = {
    "plugin.description": "Context-aware translation through any OpenAI-compatible endpoint.",

    "settings.uiLanguage.displayName": "Interface language",
    "settings.uiLanguage.description": "Language used by SmartTranslate settings, menus and messages.",
    "settings.provider.displayName": "Translation provider",
    "settings.provider.description": "Endpoint preset used for translations.",
    "settings.provider.custom": "Custom (OpenAI-compatible)",
    "settings.apiKey.displayName": "API key",
    "settings.apiKey.description": "API key for the selected provider. Vencord stores it in plain text on this machine.",
    "settings.apiKey.show": "Show API key",
    "settings.apiKey.hide": "Hide API key",
    "settings.endpoint.displayName": "Endpoint override",
    "settings.endpoint.description": "Endpoint override for the selected provider. Must be https. Required for a custom provider.",
    "settings.endpointWarning.host": "Your API key will be sent to {host}.",
    "settings.endpointWarning.invalid": "That endpoint is not a valid https URL.",
    "settings.endpointWarning.trusted": "Only use endpoints you trust.",
    "settings.model.displayName": "Model override",
    "settings.model.description": "Model override for the selected provider. Empty uses the provider default.",
    "settings.connectionTest.button": "Test connection",
    "settings.models.displayName": "Chat models",
    "settings.models.description": "Fetch the active provider's model list with its saved API key and pick a chat model.",
    "settings.models.detect": "Detect models",
    "settings.models.detecting": "Detecting…",
    "settings.models.placeholder": "Select a detected model",
    "settings.models.empty": "The provider returned no chat models.",
    "settings.usage.displayName": "Daily usage",
    "settings.usage.description": "Local token counter for today. It resets at local midnight and is not the provider's billing quota.",
    "settings.usage.today": "Today: {total} tokens ({input} in / {output} out)",
    "settings.usage.context": "context window {tokens}",
    "settings.usage.output": "max output {tokens}",
    "settings.usage.limits": "Selected model limits: {limits}.",
    "settings.usage.limitsUnknown": "Detect and select a model to see its context window and max output.",
    "settings.targetLanguage.displayName": "Translate incoming messages into",
    "settings.targetLanguage.description": "Language used for messages you translate to read.",
    "settings.outgoingLanguage.displayName": "Translate my sent messages into",
    "settings.outgoingLanguage.description": "Language used when automatically translating your outgoing messages.",
    "settings.includeContext.displayName": "Include channel context",
    "settings.includeContext.description": "Send recent channel messages as tone context. They go to the endpoint.",
    "settings.contextMessages.displayName": "Context messages",
    "settings.contextMessages.description": "How many recent messages to use as context",
    "settings.autoTranslate.displayName": "Auto-translate outgoing messages",
    "settings.autoTranslate.description": "Translate outgoing messages into the outgoing language before sending. Adds latency to every send.",
    "settings.autoTranslateIncoming.displayName": "Auto-translate incoming messages",
    "settings.autoTranslateIncoming.description": "Translate new incoming messages received after enabling. The chat bar button opens the options.",
    "settings.incomingHistoryLimit.displayName": "Recent messages on enable",
    "settings.incomingHistoryLimit.description": "When saving the options, translate up to this many existing messages from the current channel once. 0 translates only new messages.",

    "accessory.translating": "Translating…",
    "accessory.dismiss": "Dismiss",
    "accessory.retry": "Retry",
    "accessory.original": "Original",
    "accessory.hideOriginal": "Hide original",
    "accessory.translatedFrom": "translated from {language}",
    "accessory.translated": "translated",
    "accessory.missingPlaceholders": "Some mentions or links could not be restored.",

    "action.translate": "Translate",
    "action.translateSelection": "Translate selection",
    "action.translateWith": "Translate with SmartTranslate",

    "chatButton.tooltip": "SmartTranslate: auto-translation options. Right-click for quick toggles.",
    "menu.openOptions": "More options…",
    "modal.title": "SmartTranslate auto-translation",
    "modal.subtitle": "Choose which messages are translated automatically.",
    "modal.outgoing.description": "Translate your outgoing messages before sending.",
    "modal.incoming.description": "Only new messages received after enabling are translated automatically.",
    "modal.history.displayName": "Translate recent existing messages",
    "modal.history.description": "When saving, translate up to this many recent messages from the current channel once. 0 translates only new messages.",
    "modal.history.none": "0 (only new messages)",
    "modal.history.count": "{count} messages",
    "modal.cancel": "Cancel",
    "modal.save": "Save",
    "toast.missingApiKey": "SmartTranslate: add an API key in the plugin settings.",
    "toast.connectionOk": "SmartTranslate: connection OK.",

    "error.missing-key": "Add an API key in SmartTranslate settings.",
    "error.invalid-endpoint": "The endpoint must be a valid https URL.",
    "error.unauthorized": "The endpoint rejected the API key.",
    "error.rate-limit": "Rate limited by the translation endpoint. Try again shortly.",
    "error.server": "The translation endpoint failed. Try again later.",
    "error.network": "Could not reach the translation endpoint.",
    "error.timeout": "The translation request timed out.",
    "error.bad-response": "The endpoint returned an unusable response.",
    "error.aborted": "The translation was cancelled.",
    "error.too-long": "The message is too long to translate."
} as const;

export type MessageKey = keyof typeof EN;

const ES: Record<MessageKey, string> = {
    "plugin.description": "Traducción contextual mediante cualquier endpoint compatible con OpenAI.",

    "settings.uiLanguage.displayName": "Idioma de la interfaz",
    "settings.uiLanguage.description": "Idioma de los ajustes, menús y mensajes de SmartTranslate.",
    "settings.provider.displayName": "Proveedor de traducción",
    "settings.provider.description": "Preajuste del endpoint usado para traducir.",
    "settings.provider.custom": "Personalizado (compatible con OpenAI)",
    "settings.apiKey.displayName": "API key",
    "settings.apiKey.description": "API key del proveedor seleccionado. Vencord la guarda en texto plano en este equipo.",
    "settings.apiKey.show": "Mostrar API key",
    "settings.apiKey.hide": "Ocultar API key",
    "settings.endpoint.displayName": "Endpoint personalizado",
    "settings.endpoint.description": "Endpoint que sustituye al preajuste del proveedor seleccionado. Debe ser https. Obligatorio para el proveedor personalizado.",
    "settings.endpointWarning.host": "Tu API key se enviará a {host}.",
    "settings.endpointWarning.invalid": "Ese endpoint no es una URL https válida.",
    "settings.endpointWarning.trusted": "Usa solo endpoints de confianza.",
    "settings.model.displayName": "Modelo personalizado",
    "settings.model.description": "Modelo que sustituye al predeterminado del proveedor seleccionado. Vacío usa el predeterminado.",
    "settings.connectionTest.button": "Probar conexión",
    "settings.models.displayName": "Modelos de chat",
    "settings.models.description": "Consulta la lista de modelos del proveedor activo con su API key y elige un modelo de chat.",
    "settings.models.detect": "Detectar modelos",
    "settings.models.detecting": "Detectando…",
    "settings.models.placeholder": "Elige un modelo detectado",
    "settings.models.empty": "El proveedor no devolvió modelos de chat.",
    "settings.usage.displayName": "Consumo diario",
    "settings.usage.description": "Contador local de tokens de hoy. Se reinicia a medianoche local y no es la cuota de facturación del proveedor.",
    "settings.usage.today": "Hoy: {total} tokens ({input} de entrada / {output} de salida)",
    "settings.usage.context": "ventana de contexto {tokens}",
    "settings.usage.output": "máx. salida {tokens}",
    "settings.usage.limits": "Límites del modelo seleccionado: {limits}.",
    "settings.usage.limitsUnknown": "Detecta y elige un modelo para ver su ventana de contexto y máximo de salida.",
    "settings.targetLanguage.displayName": "Traducir mensajes recibidos a",
    "settings.targetLanguage.description": "Idioma usado para los mensajes que traduces para leer.",
    "settings.outgoingLanguage.displayName": "Traducir mis mensajes enviados a",
    "settings.outgoingLanguage.description": "Idioma usado al traducir automáticamente tus mensajes antes de enviarlos.",
    "settings.includeContext.displayName": "Incluir contexto del canal",
    "settings.includeContext.description": "Envía mensajes recientes del canal como contexto de tono. Se envían al endpoint.",
    "settings.contextMessages.displayName": "Mensajes de contexto",
    "settings.contextMessages.description": "Cuántos mensajes recientes usar como contexto",
    "settings.autoTranslate.displayName": "Auto-traducir mensajes enviados",
    "settings.autoTranslate.description": "Traduce tus mensajes al idioma de salida antes de enviarlos. Añade latencia a cada envío.",
    "settings.autoTranslateIncoming.displayName": "Auto-traducir mensajes recibidos",
    "settings.autoTranslateIncoming.description": "Traduce los mensajes nuevos recibidos tras activarlo. El botón de la barra de chat abre las opciones.",
    "settings.incomingHistoryLimit.displayName": "Mensajes recientes al activar",
    "settings.incomingHistoryLimit.description": "Al guardar las opciones, traduce una sola vez hasta esta cantidad de mensajes existentes del canal actual. 0 traduce solo mensajes nuevos.",

    "accessory.translating": "Traduciendo…",
    "accessory.dismiss": "Descartar",
    "accessory.retry": "Reintentar",
    "accessory.original": "Original",
    "accessory.hideOriginal": "Ocultar original",
    "accessory.translatedFrom": "traducido del {language}",
    "accessory.translated": "traducido",
    "accessory.missingPlaceholders": "No se pudieron restaurar algunas menciones o enlaces.",

    "action.translate": "Traducir",
    "action.translateSelection": "Traducir selección",
    "action.translateWith": "Traducir con SmartTranslate",

    "chatButton.tooltip": "SmartTranslate: opciones de auto-traducción. Clic derecho para alternar rápidamente.",
    "menu.openOptions": "Más opciones…",
    "modal.title": "Auto-traducción de SmartTranslate",
    "modal.subtitle": "Elige qué mensajes se traducen automáticamente.",
    "modal.outgoing.description": "Traduce tus mensajes antes de enviarlos.",
    "modal.incoming.description": "Solo se traducen automáticamente los mensajes nuevos recibidos tras activarlo.",
    "modal.history.displayName": "Traducir mensajes recientes existentes",
    "modal.history.description": "Al guardar, traduce una sola vez hasta esta cantidad de mensajes recientes del canal actual. 0 traduce solo mensajes nuevos.",
    "modal.history.none": "0 (solo mensajes nuevos)",
    "modal.history.count": "{count} mensajes",
    "modal.cancel": "Cancelar",
    "modal.save": "Guardar",
    "toast.missingApiKey": "SmartTranslate: añade una API key en los ajustes del plugin.",
    "toast.connectionOk": "SmartTranslate: conexión correcta.",

    "error.missing-key": "Añade una API key en los ajustes de SmartTranslate.",
    "error.invalid-endpoint": "El endpoint debe ser una URL https válida.",
    "error.unauthorized": "El endpoint rechazó la API key.",
    "error.rate-limit": "El endpoint de traducción aplicó un límite de velocidad. Inténtalo de nuevo en un momento.",
    "error.server": "El endpoint de traducción falló. Inténtalo de nuevo más tarde.",
    "error.network": "No se pudo conectar con el endpoint de traducción.",
    "error.timeout": "La solicitud de traducción agotó el tiempo de espera.",
    "error.bad-response": "El endpoint devolvió una respuesta no utilizable.",
    "error.aborted": "La traducción se canceló.",
    "error.too-long": "El mensaje es demasiado largo para traducirlo."
};

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = {
    es: ES,
    en: EN
};

export const MESSAGE_KEYS = Object.keys(EN) as MessageKey[];

export function resolveLocale(value: unknown): Locale {
    return value === "en" ? "en" : "es";
}

export function t(
    locale: Locale,
    key: MessageKey,
    vars?: Record<string, string | number>
): string {
    const dictionary = DICTIONARIES[locale] ?? DICTIONARIES.es;
    const template = dictionary[key] ?? DICTIONARIES.es[key] ?? key;

    if (!vars) return template;

    return template.replace(/\{(\w+)\}/g, (match, name: string) => {
        const value = vars[name];
        return value === undefined ? match : String(value);
    });
}
