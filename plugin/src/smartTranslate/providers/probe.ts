/*
 * SmartTranslate — configuration probe.
 *
 * One minimal round trip so the user can verify key, endpoint and model
 * without translating a real message. The client is injected.
 */

import { TranslationError } from "../core/errors";
import type { ChatCompletionClient } from "../core/types";

export const PROBE_SYSTEM =
    "You are a translation engine. Reply with the single word OK and nothing else.";

export const PROBE_USER = "Reply with OK.";

export async function probeProvider(client: ChatCompletionClient): Promise<string> {
    const answer = (await client({ system: PROBE_SYSTEM, user: PROBE_USER })).trim();
    if (answer === "") throw new TranslationError("bad-response");
    return answer;
}
