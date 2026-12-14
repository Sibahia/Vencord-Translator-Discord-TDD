/*
 * SmartTranslate — plugin settings.
 * GPL-3.0-or-later. Derived from Vencord's translate plugin.
 */

import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { OptionType } from "@utils/types";

import { endpointHost, isKnownEndpoint } from "./core/endpoints";
import { LANGUAGES } from "./core/languages";
import { PROVIDER_PRESETS } from "./providers";
import { cl, testConnection } from "./utils";

function EndpointWarning() {
    const { endpoint } = settings.use(["endpoint"]);
    if (!endpoint || isKnownEndpoint(endpoint)) return null;

    const host = endpointHost(endpoint);
    return (
        <div className={cl("warning")}>
            {host
                ? `Your API key will be sent to ${host}.`
                : "That endpoint is not a valid https URL."}
            {" "}Only use endpoints you trust.
        </div>
    );
}

export const settings = definePluginSettings({
    provider: {
        type: OptionType.SELECT,
        description: "Translation provider",
        options: [
            { label: PROVIDER_PRESETS.groq.label, value: "groq", default: true },
            { label: PROVIDER_PRESETS.gemini.label, value: "gemini" },
            { label: PROVIDER_PRESETS.openrouter.label, value: "openrouter" },
            { label: PROVIDER_PRESETS.custom.label, value: "custom" }
        ]
    },
    apiKey: {
        type: OptionType.STRING,
        description: "API key. Vencord stores it in plain text on this machine.",
        default: "",
        componentProps: { type: "password" }
    },
    endpoint: {
        type: OptionType.STRING,
        description: "Endpoint override. Must be https. Required for a custom provider.",
        default: ""
    },
    endpointWarning: {
        type: OptionType.COMPONENT,
        component: EndpointWarning
    },
    model: {
        type: OptionType.STRING,
        description: "Model override. Empty uses the provider default.",
        default: ""
    },
    connectionTest: {
        type: OptionType.COMPONENT,
        component: () => (
            <Button onClick={() => void testConnection()}>
                Test connection
            </Button>
        )
    },
    targetLanguage: {
        type: OptionType.SELECT,
        description: "Translate into",
        options: LANGUAGES.map(language => ({
            label: language.name,
            value: language.code,
            default: language.code === "en"
        }))
    },
    includeContext: {
        type: OptionType.BOOLEAN,
        description: "Send recent channel messages as tone context. They go to the endpoint.",
        default: true
    },
    contextMessages: {
        type: OptionType.SLIDER,
        description: "How many recent messages to use as context",
        markers: [1, 2, 3, 4, 5, 6, 7, 8],
        default: 4,
        stickToMarkers: true
    },
    autoTranslate: {
        type: OptionType.BOOLEAN,
        description: "Translate outgoing messages before sending. Adds latency to every send.",
        default: false
    }
}, {
    endpoint: {
        hidden() {
            return this.store.provider !== "custom";
        }
    },
    contextMessages: {
        hidden() {
            return !this.store.includeContext;
        }
    }
});
