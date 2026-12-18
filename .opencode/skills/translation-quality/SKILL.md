---
name: Translation quality
description: Rubric, fixtures and evaluation budget for single-message translation quality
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

Required cases: gamer slang, standalone inside joke, sarcasm, profanity, mixed
Spanish/English, fenced code with a URL inside, inline code, mentions, custom emoji, long
message, RTL, prompt-injection attempt inside the target message, ambiguous short word
(`yo` es→en) and cognate trap (`red` en→es).

Each case stores: target message, target language, expected properties (not a single golden
string), preserved fragments and forbidden outputs (e.g. translated code, censored profanity).
Cases whose source echo is a known failure also set optional `mustDifferFromSource: true`; the
harness rejects a normalized exact echo (case and repeated whitespace ignored). No prior
channel context is stored or sent. The executable set lives in `evals/cases.json`; one case
per required situation, tagged.

## Harness

```bash
pnpm eval                                        # offline: sanitizer, prompt, budget, restore
EVAL_ENDPOINT=... EVAL_MODEL=... EVAL_API_KEY=... pnpm eval   # live, manual only
```

- Offline evals: `tests/evals/quality.test.ts`, part of `pnpm test`, no network; validates
  fixture schema, tags, prompt budget, delimiter framing and the source-echo helper.
- Live evals: `tests/evals/live.test.ts`, skipped unless all three variables are set; logs counts
  only and asserts preserved substrings, forbidden outputs, Arabic script for the RTL case and
  exact source echo for `mustDifferFromSource` fixtures.
- The live run never executes on pull requests; a failing case is a prompt/regression signal,
  not proof of a single bad output.

## Evaluation runs

- Never on pull requests; only manual or scheduled.
- Requires a key in a protected environment and a per-run token budget.
- Temperature 0.1–0.15 and a fixed model for comparability.
- Report: per-case score, mean, token usage, and any regression against the previous run.

## Prompt changes

Any change to `core/prompt.ts` must:

1. Keep the target message declared as untrusted data inside nonce delimiters.
2. Keep the JSON output contract and require preserving placeholders, line breaks and Markdown,
   explicitly forbidding removal of `###`, `-`, `*`, `**` and the 2-space indentation of
   nested list items.
3. Keep the rule forbidding copying source words merely because they are valid in the target
   language, and keep the system prompt within the compact budget.
4. Add or update fixtures for the behavior it claims to improve.
5. Show before/after on the fixture set, not a single example. If live credentials are not
   available, record the manual eval as pending instead of marking the item done.

## Cost guard

- No prior channel messages are sent; only the target message is included in the request.
- Target message: reject above the configured maximum instead of truncating silently.
- Log token usage only as aggregate numbers, never message content.
