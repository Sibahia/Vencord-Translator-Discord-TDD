import { describe, expect, it } from "vitest";

import { endpointHost, isKnownEndpoint } from "../../plugin/src/smartTranslate/core/endpoints";

describe("endpoint allowlist", () => {
    it.each([
        "https://api.groq.com/openai/v1/chat/completions",
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "https://openrouter.ai/api/v1/chat/completions",
        "https://api.openai.com/v1/chat/completions"
    ])("knows the preset endpoint %s", endpoint => {
        expect(isKnownEndpoint(endpoint)).toBe(true);
    });

    it("ignores the hostname case", () => {
        expect(isKnownEndpoint("https://API.GROQ.COM/openai/v1/chat/completions")).toBe(true);
    });

    it("treats an unknown host as unknown", () => {
        expect(isKnownEndpoint("https://api.example.com/v1/chat/completions")).toBe(false);
    });

    it("does not trust a known host used as credentials", () => {
        expect(isKnownEndpoint("https://api.groq.com@evil.example/v1")).toBe(false);
    });

    it("does not trust a subdomain of a known host", () => {
        expect(isKnownEndpoint("https://api.groq.com.evil.example/v1")).toBe(false);
    });

    it("requires https", () => {
        expect(isKnownEndpoint("http://api.groq.com/openai/v1")).toBe(false);
    });

    it("returns null for an unparsable endpoint", () => {
        expect(endpointHost("not a url")).toBeNull();
        expect(isKnownEndpoint("")).toBe(false);
    });
});
