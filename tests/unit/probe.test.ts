import { describe, expect, it, vi } from "vitest";

import { TranslationError } from "../../plugin/src/smartTranslate/core/errors";
import { probeProvider } from "../../plugin/src/smartTranslate/providers/probe";

describe("probeProvider", () => {
    it("performs exactly one completion request and trims the answer", async () => {
        const client = vi.fn(async (_request: {
            system: string;
            user: string;
            signal?: { readonly aborted: boolean; };
        }) => ({ content: "  OK  " }));

        await expect(probeProvider(client)).resolves.toBe("OK");

        expect(client).toHaveBeenCalledOnce();
        const request = client.mock.calls[0]![0];
        expect(request.system).toContain("translation");
        expect(request.user.length).toBeGreaterThan(0);
        expect(request.user.length).toBeLessThan(40);
    });

    it("propagates a TranslationError unchanged", async () => {
        const failure = new TranslationError("unauthorized", { status: 401 });
        const client = vi.fn(async () => {
            throw failure;
        });

        await expect(probeProvider(client)).rejects.toBe(failure);
    });

    it("rejects an empty answer", async () => {
        const client = vi.fn(async () => ({ content: "   " }));

        await expect(probeProvider(client)).rejects.toMatchObject({ kind: "bad-response" });
    });
});
