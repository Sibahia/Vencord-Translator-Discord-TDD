# Testing

## Layers

| Layer | What | Where | Network |
| --- | --- | --- | --- |
| Unit | sanitizer, prompt, response framing guard, message content extraction, cache, languages, i18n, stylesheet/accessory layout contracts, endpoints, credentials/migration, errors, engine, store, scheduler, auto-translate guards/tracker/history selection/modal-menu wiring, outgoing placeholder/edit guards, daily usage | `tests/unit` | none |
| Provider/native | adapter with mocked `fetch`, client cache, model catalog, probe, helper with injected DNS lookup and cache | `tests/unit` | none |
| Release/installer | deterministic archives, checksums, release workflow assets; PowerShell installer flows with fake payload and CLI, non-interactive branch arguments, rollback, uninstall, dry run, SHA-256 verification | `tests/unit/release.test.ts`, `tests/unit/installer.test.ts` | localhost only for the download tests |
| Evals (offline) | fixture invariants per prompt and sanitizer | `tests/evals/quality.test.ts` | none |
| Vencord | typecheck, lint and build of the plugin | `.vencord/` checkout | install only |
| Evals (live) | real model calls against the same fixtures | `tests/evals/live.test.ts` | yes, opt-in |

## Commands

```bash
pnpm test            # all tests, no network
pnpm eval            # offline quality evals only
pnpm test:coverage   # v8 coverage with thresholds
pnpm typecheck       # tsc for core, providers and tests
pnpm lint:repo       # oxlint on our TypeScript and scripts
pnpm verify          # test + typecheck + lint + upstream check
pnpm package:release # build artifacts/ from a built .vencord checkout and plugin source
```

The release packager tests run the real `scripts/package-release.mjs` against fixture trees.
The installer tests run `scripts/install/install.ps1` with `pwsh`, a fake Vencord Installer CLI
and temporary directories: they never touch Discord or the network. Real end-to-end installs
are a manual pre-release check on Windows (fresh install, existing install, rollback, uninstall,
PowerShell 5.1 and 7).

`pnpm test` adds about 2 s of pnpm/corepack startup on Windows. For the fastest local loop,
run `node node_modules/vitest/vitest.mjs run` (≈1.5 s internal, ≈3 s wall).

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

## Manual Discord smoke test

Before a release, verify inside Discord with a real API key:

- Left click on the chat bar button opens the options modal; saving persists both toggles and the
  history limit, and cancel discards changes.
- Right click shows the quick menu; each checkbox toggles its setting immediately without
  opening the modal or launching the historical batch.
- Enabling incoming auto-translation translates only new incoming messages; loaded history,
  scrolling and channel switches do not trigger translations.
- Saving the modal with a history limit above 0 translates up to that many eligible recent
  messages from the current channel once; saving again does not repeat them.
- Own, translated, errored, dismissed and previously attempted messages are never retranslated
  automatically; explicit Retry/Translate still works.
- The icon lights up while either automatic mode is enabled, and enabling without a key shows
  the missing-API-key warning.

Last manual pass: 2026-12-17 (Windows desktop, Vencord pin `a2725546`).

## Mocks

- `fetch` is always injected (or stubbed with `vi.stubGlobal`) and never hits the network.
- Time and randomness are injected: `now` for the cache and DNS cache, `sleep` for the
  scheduler, `createNonce` for the sanitizer.
- `node:dns` is injected through `NativeDeps.lookup`, so no test resolves a real hostname.
  Tests bypass or inject `NativeDeps.dnsCache` to keep cached results isolated.
- `@webpack/common` is never imported by tests; if a module needs it, the module is wrong.

## Fixtures

`tests/fixtures/messages.ts` must cover:

- slang and memes, sarcasm, profanity, mixed languages
- fenced code, inline code, mentions, custom emojis, URLs
- text that already contains a placeholder-like token
- RTL and emoji sequences
- very long messages (4 000 characters)
- prompt-injection attempts inside the target message

## Quality evals

`evals/cases.json` holds fourteen cases, one per required situation (gamer slang, inside joke,
sarcasm, profanity, mixed languages, fenced code with a URL, inline code, mentions, custom
emoji, long message, RTL target, prompt injection in the target message, ambiguous short word
and cognate trap). Schema:

```json
{
  "id": "unique-slug",
  "tags": ["one required tag"],
  "targetLanguage": "es",
  "message": "target message",
  "preserved": ["substrings that must survive byte for byte"],
  "forbiddenOutput": ["substrings a good translation must not contain"],
  "script": null,
  "mustDifferFromSource": false,
  "notes": "what this case proves"
}
```

`mustDifferFromSource` is optional; when true, live eval rejects an exact echo of the source
message after normalizing case and repeated whitespace. Offline (`pnpm eval`, also part of
`pnpm test`) asserts, per case: lossless round trip, every preserved fragment tokenized and
restored, one delimiter pair around the target message, target language declared, prompt under
4 000 characters, schema flags (including the exact source-echo cases), and a compliant JSON
answer parsed back to the exact original.

Live (`EVAL_ENDPOINT`, `EVAL_MODEL`, `EVAL_API_KEY` set, then `pnpm eval`) makes real calls and
checks the same mechanical properties plus forbidden outputs, script and exact source echo. It
is skipped in CI, never runs on pull requests, and logs counts only. Record scores by hand in
the PR; never commit a key or a raw translation dump.

## Quality gates

- Coverage thresholds on `core/`, `providers/` and the desktop `native.ts` helper: 85%
  lines/statements/functions, 80% branches. `native.ts` stays Electron-free on purpose so it
  can be tested in Node; the handler accepts `unknown` as its IPC event.
- Efficiency guards are tests: compact prompt budget (557-char system prompt, total under 700
  chars for a typical message), adaptive `max_tokens` bounds (256–1024), no context payload,
  in-flight dedupe, scheduler concurrency and "cache hit makes no request".
- Suite target: under 5 seconds for the core suite; the PowerShell installer tests add a few
  seconds of `pwsh` process startup. It runs in one worker with `isolate: false`
  (`vitest.config.ts`): ~1.5 s instead of ~6.4 s for the core tests. No test uses `vi.mock`, and
  every file that mutates globals or timers resets them in `afterEach`; a test that needs a
  fresh module registry must call `vi.resetModules()`.
- Evals never run on pull requests; they require a secret and a token budget.

## Writing a test

1. Write the failing test that describes the behavior.
2. Run `pnpm test` and confirm the failure is the expected one.
3. Implement the smallest change.
4. Re-run the full suite, not just the new file.
