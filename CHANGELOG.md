# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.2] - 2026-12-18

### Changed

- Translation is now strictly 1:1: previous channel messages are no longer sent as context
  and the `includeContext` / `contextMessages` settings, `selectContext` and `[CONTEXT]`
  prompt block were removed.
- Prompt now requires preserving every line break and Markdown exactly (`###`, `-`, `*`,
  `**`, `_`, `||`, backticks, links) and explicitly forbids removing Markdown prefixes,
  bold markers or the 2-space indentation of nested list items, and `parseResponse` preserves
  meaningful leading and trailing line breaks instead of trimming the translation.
- Prompt rule 2 forbids copying source words merely because they are valid in the target
  language (6 rules, 557 characters for an English target). Eval fixtures now cover ambiguous
  short words (`yo` → `I`) and cognate traps (`red` → `rojo`) with an exact source-echo check.
- Sanitizer also protects `@everyone` and `@here` with per-request nonce tokens.
- The translation accessory now renders parsed output through Discord's native
  `Parser.parse` (headings, lists, links and emoji links) inside a single block wrapper
  carrying Discord's native `markup` and `messageContent` classes plus scoped fallback CSS
  for lists, headings and inline code, memoized by translation and channel id. The card is a
  flex row with a fixed decorative icon
  and a `min-width: 0` content column; live states expose `role="status"`, `aria-live` and
  `aria-busy`, and decorative icons are `aria-hidden`.
- Translation store subscriptions are per message id, so publishing or clearing one entry
  notifies only the affected accessory; callers subscribe with `subscribe(messageId,
  listener)`.

### Fixed

- Outgoing auto-translation now keeps the original message and shows a warning when the model
  drops a placeholder, instead of sending the partial translation. The pre-send hook no longer
  overwrites a message edited while the translation was in flight.
- Translations no longer display or cache leaked request framing delimiters (`<<<nonce` /
  `nonce>>>`): a single exact outer pair is unwrapped and any remaining nonce delimiter fails
  as an unusable response. The per-request nonce is also rejected if it appears anywhere in
  the source text.

### Removed

- The **Original** toggle on translated messages, its `.vc-st-original` CSS and the
  `accessory.original` / `accessory.hideOriginal` i18n keys. Dismiss, Retry, source-language
  metadata and the missing-placeholder warning remain.

## [0.4.1] - 2026-12-17

### Changed

- Bumped the pinned Vencord snapshot from `a2725546` to `69557744`. Upstream advanced four
  commits touching non-plugin files only; no translation plugin adaptation or dependency
  change was needed.

## [0.4.0] - 2026-12-17

### Added

- Language flag next to the source language in the translation accessory.
- `authors` attribution resolves the plugin author's Discord avatar.
- Per-provider credentials: API key, endpoint override and model override are stored
  separately for each provider and restored when switching; legacy global values are migrated
  to the active provider on first start.
- API key field with an in-field eye button to show or hide the key, following Discord's
  native input styling and localized labels.
- Incoming auto-translation (`autoTranslateIncoming`, off by default) triggered from the
  translation accessory with own-message, existing-state, per-content-target dismissal,
  attempted-message and new-after-baseline guards; loaded history is never translated
  automatically and automatic failures stay in the accessory without toast spam.
- Chat bar options modal (left click) for outgoing and incoming auto-translation plus a
  bounded recent-history limit (`incomingHistoryLimit`, 0–20, default 0, applied once on save
  in the current channel) and a right-click quick menu with checkable toggles for both modes.
- Model catalog in settings: “Detect models” fetches the active provider's chat models from
  the derived `GET /models` endpoint, sends the API key only in `Authorization`, caches the
  list in memory and lets the user pick one for the active provider.
- Token usage from the provider is reported to a local daily counter in settings (resets on
  local calendar day change) alongside the selected model's detected context window and max
  output tokens.
- In-flight deduplication and reusable provider clients (`1a`), a bounded FIFO scheduler with
  429 retries (`1b`), and a 30-second DNS cache for validated public resolutions
  (`core/dnsCache.ts`, used by the native helper) (`1c`).

### Changed

- Prompt compacted from 7 to 5 rules (system prompt 653 → 556 characters; average eval
  prompt 892 → 795 characters) and `max_tokens` is now derived per request from the prompt
  size, clamped to 256–1024, instead of a fixed 1024 ceiling.
- Translation accessory is now a neutral card built only from Discord semantic tokens
  (`--background-base-low`, `--border-subtle`, `--text-default`): uniform 8px border with no
  coloured accent bar, language label on `--background-tertiary`/`--text-muted`, and Original,
  Dismiss and Retry sharing one filled secondary-button style with a 0.15s hover transition.
- Chat bar button rebuilt as a self-contained layered effect: compact rotating pastel aura,
  subtle cursor spotlight and hover sparkles. It lights up while either auto-translation mode is
  on and keeps the icon on `--interactive-normal`/`--interactive-hover`/`--interactive-active`,
  like Discord's native buttons. Left click opens options; right click shows quick toggles.

### Fixed

- API key field looked like a nested, rounder box because its stylesheet re-painted the input
  on top of Discord's `TextInput` wrapper, which already owns the background, border,
  `--radius-sm` corners, 40px height and focus ring. The input now only reserves padding for
  the eye button, which is anchored to the field's vertical centre.
- Chat bar tooltip stayed visible after the pointer left the button because the plugin
  overrode Vencord's `onMouseLeave`; the handler is no longer passed.
- The hover spotlight no longer washes out the 文A icon: it sits below the icon and uses a
  low-opacity tint.

## [0.3.0] - 2026-12-15

### Added

- Interface language setting (`uiLanguage`, Spanish by default, English optional) with a pure
  `core/i18n.ts` dictionary covering settings, accessory, menus, toasts and localized errors.
- Separate reading and writing language settings: `targetLanguage` translates incoming messages
  (default Spanish) and `outgoingLanguage` translates sent messages (default English). The
  stored per-message state now includes the target language, so changing the reading language
  hides stale translations.
- Windows installer in `SmartTranslate-Setup.zip` (`Install.cmd` + `install.ps1`): copies the
  bundled `dist/` to `%LOCALAPPDATA%\SmartTranslate`, downloads the official Vencord Installer
  CLI v1.5.2 and verifies its pinned SHA-256 before execution, patches Discord with a dev
  install scoped to the child process, rolls back on failure, and offers `-DryRun`, `-Uninstall`,
  `-Branch`, `-InstallerPath` and `-Force`. An offline variant that bundles the CLI inside the
  zip is documented as future work.
- `scripts/package-release.mjs`: dependency-free deterministic ZIP writer (maximum deflate) that
  builds `smartTranslate.zip`, `vencord-dist.zip`, `SmartTranslate-Setup.zip` and `SHA256SUMS`.
  The release workflow attests and publishes all four assets.
- Release and installer tests: `tests/unit/release.test.ts` (archive contents, determinism,
  checksum manifest, provenance workflow) and `tests/unit/installer.test.ts` (fake payload and
  CLI, rollback, uninstall, dry run, SHA-256 mismatch).

### Fixed

- Translation accessory text was invisible in themes where legacy `--text-normal` resolves to
  the background colour. Styles now use current Discord theme tokens (`--text-default`,
  `--text-muted`/`--text-subtle`, `--text-link`, `--text-danger`, `--status-*`, `--brand-500`)
  with safe fallbacks, plus improved accessory spacing, subtle tint and original-text styling.
- `Install.cmd` now works under Windows PowerShell 5.1 without `-PayloadDir`: the installer
  resolves its bundled `dist/` folder in the script body instead of relying on `$PSScriptRoot`
  in a `param()` default, which is empty on PowerShell 5.1. Added a Windows PowerShell 5.1
  regression test.
- The Vencord Installer CLI download is verified with a built-in .NET SHA-256 helper instead of
  the `Get-FileHash` cmdlet, so installs no longer fail when that cmdlet is unavailable in the
  user's Windows PowerShell session. Added download/hash tests that run without `Get-FileHash`
  under Windows PowerShell 5.1.
- The installer now always passes `--branch` to VencordInstallerCli (`auto` by default) for both
  install and uninstall, so the CLI no longer hangs at its interactive Discord selection prompt.
  `-Branch stable|ptb|canary` selects a specific branch non-interactively; `-DryRun` reports the
  branch that would be used.

## [0.2.0] - 2026-12-14

### Added

- Settings warning when the endpoint override points outside the preset hosts
  (`core/endpoints.ts`, with tests); it names the exact host that will receive the API key.
- The desktop helper resolves the hostname with `node:dns` and rejects loopback, private,
  link-local, CGNAT, multicast and reserved addresses before fetching. `NativeDeps.lookup`
  keeps the tests offline.
- Release artifact `vencord-dist.zip`: a production Vencord build with the plugin inside, so a
  release can be installed without compiling Vencord. Both assets are checksummed and attested.
- `docs/checklist.md`: weighted progress checklist against the `0.1.0` scope, with the open
  debt listed separately.
- Tag ruleset (`.github/rulesets/tags.json`): `v*` tags cannot be deleted or updated, with no
  bypass actors.

### Changed

- CI runs `pnpm test:coverage`, so the coverage thresholds block a pull request.
- Test suite startup cut from ~6.4 s to ~1.5 s: one worker, no per-file sandbox. Coverage
  still passes its thresholds (96.3 % lines, 91.5 % branches).
- Install docs cover the prebuilt release and the source build, and list the OpenRouter preset.
- `docs/security.md` now matches the code: DNS validation is documented with its residual
  rebinding risk, and live evals are described as a local, manual run.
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

[Unreleased]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/compare/v0.4.2...HEAD
[0.4.2]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases/tag/v0.4.2
[0.4.1]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases/tag/v0.4.1
[0.4.0]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases/tag/v0.4.0
[0.3.0]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases/tag/v0.3.0
[0.2.0]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases/tag/v0.2.0
[0.1.0]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases/tag/v0.1.0
