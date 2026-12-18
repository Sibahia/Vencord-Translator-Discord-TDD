# P4 — offline quality evals

## Objective

Give the prompt a scored, reproducible fixture set that runs in CI without a network: twelve
required chat situations, each asserting the mechanical properties a translation must keep
(placeholders restored, code untouched, delimiters not escapable, prompt budget) plus an
opt-in live run that checks the same properties against a real provider.

## Scope

- `evals/cases.json`: twelve cases with tags covering the skill's required set (gamer slang,
  inside joke, sarcasm, profanity, mixed languages, fenced code with a URL, inline code,
  mentions, custom emoji, long message, RTL target, prompt injection in the target message).
- `tests/evals/quality.test.ts`: offline invariants per case, fixture schema and coverage of the
  required tags, prompt delimiter and budget checks.
- `tests/evals/live.test.ts`: skipped unless `EVAL_ENDPOINT`, `EVAL_MODEL` and `EVAL_API_KEY`
  are set; asserts preserved substrings, forbidden outputs and script, logs counts only.
- `docs/testing.md` and the `translation-quality` skill: how to run both modes.

Out of scope: automatic semantic scoring, prompt changes, new dependencies, CI secrets.

## Acceptance tests

- `pnpm test` runs the offline eval file; it fails if a fixture loses a placeholder, a code
  fence is tokenized leaf-first, the target-message delimiter can be closed by fixture
  content, a prompt exceeds the character budget, or a required tag is missing.
- Live file reports `skipped` in CI (no key) and never prints message content.

## Contracts

- Fixture schema documented in `docs/testing.md`; no change to `core/` or settings.

## Risks

- Fixtures drift from real chat; review them when a live run disagrees.
- A live run costs tokens; it stays opt-in and manual.

## Verification

`pnpm verify`; live mode is manual only.
