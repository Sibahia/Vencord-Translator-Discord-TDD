---
name: Test harness
description: How to write, run and debug SmartTranslate tests, mocks, fixtures and thresholds
---

# Test harness

## Commands

```bash
pnpm test
pnpm test -- tests/unit/sanitizer.test.ts
pnpm test:coverage
pnpm typecheck
pnpm verify
```

## Layout

```
tests/unit/          pure logic, provider adapter, native helper
tests/fixtures/      messages and provider payloads
tests/evals/         offline fixtures and the opt-in live run
```

## Rules

- No network. Inject `fetch` or stub it with `vi.stubGlobal`; inject `NativeDeps.lookup`
  instead of resolving a real hostname.
- No real timers. Inject `now` for the cache; use `vi.useFakeTimers` only if unavoidable.
- No unseeded randomness. Inject `createNonce`.
- Never import `@webpack/common` in a test; if a module needs it, the module belongs in `ui/`
  or `utils.ts`, not `core/`.
- Each behavior change needs a test that fails before the change.

## Fixtures

`tests/fixtures/messages.ts` covers slang, sarcasm, profanity, code blocks, mentions, custom
emojis, URLs, RTL, very long text, placeholder-looking text and prompt injection.

## Assertions that encode the design

- Round-trip: `restore(sanitize(text)) === text`.
- Efficiency: payload length, no context payload, truncation.
- Cache: a second call with the same key performs no request.
- Errors: 401 → unauthorized, 429 + Retry-After → rate-limit, 5xx → server, abort → aborted.

## Coverage

Thresholds live in `vitest.config.ts` and apply to `core/` and `providers/`. Do not lower them
to make a change pass; add the missing test.

## Debugging

1. Run the single failing test.
2. Read the first assertion, not the whole output.
3. If it only fails in the full suite, look for shared mutable state or fake timers.
