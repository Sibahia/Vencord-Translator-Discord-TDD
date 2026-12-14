---
name: Translation quality
description: Rubric, fixtures and evaluation budget for contextual translation quality
---

# Translation quality

## Rubric

Score each dimension 0–2; a release needs at least 10/12 on the fixture set.

| Dimension | 0 | 1 | 2 |
| --- | --- | --- | --- |
| Meaning | changed | partially preserved | fully preserved |
| Tone | neutralized | close | matches slang/sarcasm/profanity |
| Naturalness | literal | understandable | native chat phrasing |
| Syntax | tokens/markdown broken | minor drift | intact and in position |

## Fixture set

Required cases: gamer slang, inside joke needing context, sarcasm, profanity, mixed
Spanish/English, fenced code with a URL inside, inline code, mentions, custom emoji, long
message, RTL, prompt-injection attempt in context.

Each case stores: context messages, target message, target language, expected properties
(not a single golden string), and forbidden outputs (e.g. translated code, censored profanity).
The executable set lives in `evals/cases.json`; one case per required situation, tagged.

## Harness

```bash
pnpm eval                                        # offline: sanitizer, prompt, budget, restore
EVAL_ENDPOINT=... EVAL_MODEL=... EVAL_API_KEY=... pnpm eval   # live, manual only
```

- Offline evals: `tests/evals/quality.test.ts`, part of `pnpm test`, no network.
- Live evals: `tests/evals/live.test.ts`, skipped unless all three variables are set; logs counts
  only and asserts preserved substrings, forbidden outputs and Arabic script for the RTL case.
- The live run never executes on pull requests; a failing case is a prompt/regression signal,
  not proof of a single bad output.

## Evaluation runs

- Never on pull requests; only manual or scheduled.
- Requires a key in a protected environment and a per-run token budget.
- Temperature 0.1–0.15 and a fixed model for comparability.
- Report: per-case score, mean, token usage, and any regression against the previous run.

## Prompt changes

Any change to `core/prompt.ts` must:

1. Keep the context declared as untrusted data.
2. Keep the JSON output contract.
3. Add or update fixtures for the behavior it claims to improve.
4. Show before/after on the fixture set, not a single example.

## Cost guard

- Context: at most 8 messages, 200 characters each.
- Target message: reject above the configured maximum instead of truncating silently.
- Log token usage only as aggregate numbers, never message content.
