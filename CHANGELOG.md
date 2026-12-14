# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Tag ruleset (`.github/rulesets/tags.json`): `v*` tags cannot be deleted or updated, with no
  bypass actors.

### Changed

- Pinned Vencord to `a2725546` (no plugin-file changes upstream).

## [0.1.0] - 2026-12-14

### Added

- Repository bootstrap: GPL-3.0 license, NOTICE, README (English and Spanish), security and
  contribution policies.
- Pure `core/` contracts: placeholder sanitizer with per-request nonce, prompt builder with
  nonce-delimited untrusted context, bounded context selection, LRU/TTL cache, language list,
  typed error taxonomy and orchestration engine.
- OpenAI-compatible provider adapter with injected `fetch`, endpoint validation and status
  mapping (401/403, 429 with `Retry-After`, 5xx, network, abort, timeout).
- Vitest suite (units, adversarial fixtures, mocked-fetch integration) with coverage thresholds
  over `core/`, `providers/` and the desktop `native.ts` helper.
- Repository invariant tests: AGENTS.md size, pinned upstream lockfile, zero runtime
  dependencies, `core/` purity, documented skills.
- Scripts: `sync-to-vencord.mjs`, `check-upstream.mjs`, `verify.mjs`.
- CI (`test`, `typecheck`, `lint`, gated `build` against the pinned Vencord checkout), gitleaks,
  release workflow with artifact, checksum and provenance attestation.
- Branch protection rulesets for a solo maintainer and for two reviewers.
- OpenCode agents, commands and project skills.

### Added — plugin port

- Vencord entry points: message context menu (selection or message), message popover button,
  inline translation accessory, chat bar auto-translate toggle, and pre-send auto-translation.
- Settings: provider, API key, endpoint/model overrides, target language, context toggle and
  size, auto-translate.
- Desktop native helper `request` with HTTPS-only validation, private-host blocking, redirects
  disabled, 60s timeout cap and only status/body/Retry-After returned to the renderer.
- 21 tests for the desktop helper: URL/credential/private-host rejection, header forwarding,
  transport error mapping and the default, custom and capped timeouts. The helper imports no
  Electron types so it runs in Node.
- Accessory states: loading, error, translation with optional original, dismiss and a warning
  when placeholders could not be restored.

### Added — feedback and recovery

- Inline **Retry** on a failed translation; it re-runs the same message with the current settings.
- **Test connection** button in the plugin settings: one minimal request that reports success or
  the mapped error as a toast, without translating a real message.
- `core/store.ts`: the per-message translation state left `utils.ts` and is now unit tested
  (loading → ready, content-change invalidation, clear, unsubscribe during notification).
- `providers/probe.ts`: single-round-trip probe with an injected client.

### Added — quality evals

- `evals/cases.json`: twelve tagged cases covering gamer slang, inside joke, sarcasm, profanity,
  mixed languages, fenced code with a URL, inline code, mentions, custom emoji, long message,
  RTL target and prompt injection in context.
- Offline eval suite (`pnpm eval`, also in `pnpm test`): lossless round trip, preserved fragments
  restored verbatim, one nonce delimiter pair per block, declared target language, 4 000
  character prompt budget, compliant JSON parsed back to the original.
- Opt-in live suite (`EVAL_ENDPOINT`/`EVAL_MODEL`/`EVAL_API_KEY`), skipped in CI, asserting
  preserved fragments, forbidden outputs and Arabic script; logs counts only.

[Unreleased]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases/tag/v0.1.0
