/*
 * SmartTranslate — endpoint allowlist for the settings warning.
 * Pure: no Vencord, React or DOM imports.
 */

/** Hosts whose endpoints ship with a preset. */
export const KNOWN_PROVIDER_HOSTS: readonly string[] = [
    "api.groq.com",
    "generativelanguage.googleapis.com",
    "openrouter.ai",
    "api.openai.com"
];

/** Hostname of an https endpoint, or `null` when it does not parse. */
export function endpointHost(endpoint: string): string | null {
    try {
        const url = new URL(endpoint);
        return url.protocol === "https:" ? url.hostname.toLowerCase() : null;
    } catch {
        return null;
    }
}

/** True when the endpoint is https and belongs to a known provider. */
export function isKnownEndpoint(endpoint: string): boolean {
    const host = endpointHost(endpoint);
    return host !== null && KNOWN_PROVIDER_HOSTS.includes(host);
}
