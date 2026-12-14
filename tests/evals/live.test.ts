/*
 * Opt-in live evaluation. Never runs on pull requests: it is skipped unless
 * EVAL_ENDPOINT, EVAL_MODEL and EVAL_API_KEY are set in the environment.
 * Logs counts only, never message content, prompts or keys.
 */

import { afterAll, describe, expect, it } from "vitest";

import cases from "../../evals/cases.json";
import { translate } from "../../plugin/src/smartTranslate/core/engine";
import type { ContextEntry, TranslationValue } from "../../plugin/src/smartTranslate/core/types";
import {
    createOpenAiCompatibleClient,
    type FetchLike
} from "../../plugin/src/smartTranslate/providers/openaiCompatible";

interface EvalCase {
    id: string;
    tags: string[];
    targetLanguage: string;
    context: ContextEntry[];
    message: string;
    preserved: string[];
    forbiddenOutput: string[];
    script: "arabic" | null;
    notes: string;
}

const fixtures = cases as EvalCase[];

const endpoint = process.env.EVAL_ENDPOINT?.trim();
const model = process.env.EVAL_MODEL?.trim();
const apiKey = process.env.EVAL_API_KEY?.trim();
const enabled = Boolean(endpoint && model && apiKey);

const client = enabled
    ? createOpenAiCompatibleClient({
        endpoint: endpoint!,
        apiKey: apiKey!,
        model: model!,
        fetch: globalThis.fetch as unknown as FetchLike
    })
    : null;

let requests = 0;

afterAll(() => {
    if (enabled) console.info(`live evals: ${requests} request(s) for ${fixtures.length} fixture(s)`);
});

describe.skipIf(!enabled)("live translation evals", () => {
    for (const fixture of fixtures) {
        it(fixture.id, async () => {
            const value: TranslationValue = await translate(
                { provider: client! },
                {
                    text: fixture.message,
                    targetLanguage: fixture.targetLanguage,
                    context: fixture.context,
                    namespace: `eval-${model}`
                }
            );
            requests++;

            expect(value.missingPlaceholders ?? [], fixture.id).toHaveLength(0);

            for (const fragment of fixture.preserved) {
                expect(value.translation, `${fixture.id} lost a placeholder`).toContain(fragment);
            }

            for (const forbidden of fixture.forbiddenOutput) {
                expect(value.translation.toLowerCase(), `${fixture.id} produced a forbidden output`)
                    .not.toContain(forbidden.toLowerCase());
            }

            if (fixture.script === "arabic") {
                expect(/[\u0600-\u06FF]/.test(value.translation), `${fixture.id} is not Arabic script`)
                    .toBe(true);
            }
        }, 30_000);
    }
});
