# Testing

## Layers

| Layer | What | Where | Network |
| --- | --- | --- | --- |
| Unit | sanitizer, prompt, context, cache, languages, errors, engine | `tests/unit` | none |
| Integration | provider adapter with mocked `fetch` | `tests/integration` | none |
| Vencord | typecheck, lint and build of the plugin | `.vencord/` checkout | install only |
| Evals (opt-in) | real model calls against fixtures | manual / scheduled | yes |

## Commands

```bash
pnpm test            # all tests, no network
pnpm test:coverage   # v8 coverage with thresholds
pnpm typecheck       # tsc for core, providers and tests
pnpm lint:repo       # oxlint on our TypeScript
pnpm verify          # test + typecheck + lint + upstream check
```

Vencord verification (requires a checkout, ~2 GB):

```bash
pnpm sync
cd .vencord
corepack enable
pnpm install --frozen-lockfile
pnpm test:ts
pnpm lint
pnpm buildStandalone --dev
```

CI runs the same steps on the commit pinned in `vencord.lock.json`.

## Mocks

- `fetch` is always injected (or stubbed with `vi.stubGlobal`) and never hits the network.
- Time and randomness are injected: `now` for the cache, `createNonce` for the sanitizer.
- `@webpack/common` is never imported by tests; if a module needs it, the module is wrong.

## Fixtures

`tests/fixtures/messages.ts` must cover:

- slang and memes, sarcasm, profanity, mixed languages
- fenced code, inline code, mentions, custom emojis, URLs
- text that already contains a placeholder-like token
- RTL and emoji sequences
- very long messages (4 000 characters)
- prompt-injection attempts inside context messages

## Quality gates

- Coverage thresholds on `core/`, `providers/` and the desktop `native.ts` helper: 85%
  lines/statements/functions, 80% branches. `native.ts` stays Electron-free on purpose so it
  can be tested in Node; the handler accepts `unknown` as its IPC event.
- Efficiency guards are tests: payload size, context count, truncation and "cache hit makes no
  request".
- Suite target: under 5 seconds locally.
- Evals never run on pull requests; they require a secret and a token budget.

## Writing a test

1. Write the failing test that describes the behavior.
2. Run `pnpm test` and confirm the failure is the expected one.
3. Implement the smallest change.
4. Re-run the full suite, not just the new file.
