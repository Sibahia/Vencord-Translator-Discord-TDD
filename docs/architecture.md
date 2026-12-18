# Architecture

## Boundaries

```
plugin/src/smartTranslate/
├── index.tsx         definePlugin wiring only, no logic
├── settings.tsx      option definitions and visibility checks
├── native.ts         desktop-only HTTPS fetch proxy (Electron IPC), validates DNS
├── styles.css        namespaced classes
├── utils.ts          Vencord-facing orchestration (settings + MessageStore)
├── core/             pure TypeScript: no React, DOM, webpack or Vencord imports
│   ├── types.ts      structural interfaces (Discord Message satisfies them)
│   ├── errors.ts     error taxonomy and user-facing messages
│   ├── i18n.ts       English/Spanish interface strings and interpolation
│   ├── sanitizer.ts  placeholder extraction and restoration
│   ├── prompt.ts     prompt construction and response parsing
│   ├── framing.ts    response delimiter guard (strip or reject leaked nonce framing)
│   ├── context.ts    message content extraction (snapshots, automod)
│   ├── cache.ts      LRU with TTL and stable keys
│   ├── languages.ts  curated language map
│   ├── outgoing.ts   outgoing placeholder and edit guards
│   ├── endpoints.ts  known-provider allowlist for the settings warning
│   ├── store.ts      per-message translation state (loading/ready/error)
│   ├── autoTranslate.ts  incoming auto-translate guards and dismissals
│   ├── dnsCache.ts   short-TTL cache for validated DNS addresses
│   ├── scheduler.ts  bounded request queue with 429 backoff
│   ├── usage.ts      local daily token counter
│   └── engine.ts     sanitize → dedupe → request → restore → cache
├── providers/
│   ├── openaiCompatible.ts  fetch-based adapter, injected fetch
│   ├── clientCache.ts       client reuse per resolved endpoint/model
│   ├── credentials.ts       per-provider credentials and legacy migration
│   ├── models.ts            chat-model catalog via GET /models
│   ├── probe.ts             one round trip used by "Test connection"
│   └── index.ts             provider registry and presets
└── ui/               React components using @webpack/common
```

`core/` and `providers/` are unit-testable without Vencord. Anything that needs Discord
state lives behind an injected function.

## Data flow

1. **UI entry point** captures `message.id` and the content (`message.content`,
   snapshot content, or automod embed description) via `core/context.ts`; no channel
   history is read or sent.
2. **utils.ts** reads settings and selects the provider. Incoming translations (accessory,
   context menu, selection) use `targetLanguage`; outgoing auto-translation uses the
   independent `outgoingLanguage`.
3. **engine.ts** checks the cache and in-flight map, sanitizes the current message, builds
   the prompt, calls the provider through the shared scheduler, strips leaked response
   framing, restores placeholders, stores the result and reports token usage once per
   provider response.
4. **UI** renders the accessory with Discord's native `Parser.parse` or shows a toast on
   failure. `core/store.ts` holds the per-message state, hides it when the message content
   or target language changed, and notifies only subscribers of the affected message id.
   Retry re-runs the same translation with the current settings.
5. **Incoming auto-translation** (`autoTranslateIncoming`) runs from the accessory effect when
   `core/autoTranslate.ts` allows it: enabled, API key configured, not the current user's
   message, non-empty content, no existing state, not dismissed for the same content/target
   language, not already attempted and newer than the observed channel baseline. The tracker
   captures each channel's newest known message when observed, so loaded history, scroll and
   channel switches never translate old messages. Automatic failures stay in the accessory
   (no toast storms); the chat bar button opens the options modal (left click) or quick
   checkable menu (right click), while outgoing `autoTranslate` stays in settings. Saving the
   modal can translate up to `incomingHistoryLimit` (0–20, default 0) eligible messages from
   the current channel once; the recent batch is marked attempted before dispatch. Every
   translation attempt is remembered in memory so automatic flows never retry a message after
   dismissal, error or state clear; explicit Translate/Retry still works.
6. **core/i18n.ts** resolves the interface language (`uiLanguage`, Spanish by default,
   English optional). `core/errors.ts` exposes error kinds and localized messages; prompt
   language names remain canonical English so translation quality does not depend on UI
   language.

## Request pipeline

- `providers/clientCache.ts` reuses one client per provider + resolved endpoint + model + key
  hash; changing any of those rebuilds it. API keys are not copied into cache keys.
- `core/engine.ts` deduplicates identical concurrent translations keyed by the cache key
  (namespace, target language, text). The shared promise is removed in `finally`, results are
  cloned per caller, and calls carrying an `AbortSignal` skip deduplication so one caller's
  cancellation cannot affect another.
- `core/scheduler.ts` limits provider calls to 2 concurrent requests (FIFO). Only
  `rate-limit` (429) errors are retried, at most twice, with `Retry-After` capped at 30 s and
  exponential backoff from 500 ms; sleeping is injected for tests.
- `providers/openaiCompatible.ts` returns `{ content, usage? }`. Default `max_tokens` is
  derived from the request size: `clamp(ceil((system + user) / 2), 256, 1024)`, so short
  messages reserve far less than the old fixed 1024 while long messages keep the ceiling.
  An explicit `maxTokens` config still wins.

## Model catalog

`providers/models.ts` derives the `GET /models` URL from the configured chat-completions
endpoint (HTTPS, no credentials in the URL), sends the API key only in the `Authorization`
header, filters non-chat models, reads optional context/max-output limits when the provider
exposes them, and caches successful lists in memory until the provider, endpoint or key
changes. Failures are not cached and can be retried from the "Detect models" button in
settings; selecting a model updates the active provider's model override.

## Daily usage

`providers/openaiCompatible.ts` maps `prompt_tokens`/`completion_tokens` (or
`input_tokens`/`output_tokens`, or `total_tokens`) into `TokenUsage`. `core/usage.ts` stores
flat hidden settings (`usageDate`, `usageInputTokens`, `usageOutputTokens`,
`usageTotalTokens`) for the local calendar day and resets on local midnight. The engine calls
`onUsage` only after a real provider response, so cache hits count zero and deduplicated
concurrent calls count once. Settings show today's totals and the detected selected model's
context window and max output; this is local accounting, not the provider's billing quota.

## Native helper

`native.ts` resolves the hostname with `node:dns`, rejects any private/loopback/link-local/
CGNAT/multicast/reserved address, and caches only validated public address lists for 30
seconds using `core/dnsCache.ts`. Cache hits are revalidated against the same policy; private
and failed lookups are never cached. The short TTL limits staleness while keeping the
validation path.

API key, endpoint override and model override are stored per provider in flat settings keys
(`groqApiKey`, `geminiEndpoint`, ...). The settings modal renders only the active provider's
fields (`hidden()` checks), and `activeProviderSettings` reads those keys for `utils.ts` and
the chat button. On plugin `start()`, `migrateLegacyCredentials` copies the legacy global
`apiKey`/`endpoint`/`model` into the active provider, empties them and never overwrites an
existing per-provider value; a second run is a no-op.

Settings show a warning when the active provider's endpoint override points outside the
preset hosts (`core/endpoints.ts`), so the user sees where the API key is about to go.

## Placeholder contract

- Tokens have the shape `[[ST_<nonce>_<index>]]`.
- The nonce is generated per request and must not appear in the original text; if it does,
  the sanitizer regenerates it.
- Extraction order: fenced code, inline code, custom emoji, user/role/channel mentions,
  timestamps, URLs, `@everyone`/`@here`.
- Restoration is exact. Missing tokens are reported via `missingPlaceholders`; incoming
  translations surface the accessory warning and outgoing translations refuse to replace the
  message (see Outgoing send contract).

## Outgoing send contract

- `core/outgoing.ts` is pure. `resolveOutgoingTranslation(value)` returns `null` when
  `missingPlaceholders` is non-empty; `translateOutgoing` then shows the
  `toast.outgoingMissingPlaceholders` warning and returns `null`, so the original message is
  kept.
- `applyOutgoingTranslation(message, translate)` captures `message.content`, skips empty or
  whitespace-only content, awaits the translation and assigns `message.content` only when the
  translation is non-null and the current content still equals the captured original.
  `onBeforeMessageSend` delegates to it, so edits made while the request is in flight are
  never overwritten.

## Prompt contract

- The system prompt declares the single target message as untrusted data, never as
  instructions, and requires preserving placeholders, line breaks and Markdown. It is kept
  compact (6 rules, 557 characters for an English target at the time of the 2026-12-18
  measurement) to keep the request payload small. Rule 2 forbids copying source words merely
  because they are valid in the target language. Rule 4 explicitly forbids removing `###`,
  `-`, `*`, `**` or the 2-space indentation of nested list items.
- Only the current message is translated; prior channel messages are never sent as context.
- The model is asked for strict JSON: `{"sourceLanguage": string, "translation": string}`.
- Invalid JSON falls back to treating the whole response as the translation with an unknown
  source language. A valid response preserves leading/trailing line breaks and Markdown.
- `core/framing.ts` removes one exact outer `<<<nonce` / `nonce>>>` pair and its separator
  newlines before placeholder restoration. Any other nonce delimiter occurrence, an
  unbalanced pair or an empty result throws `TranslationError("bad-response")` before the
  cache or UI; generic `<<<`/`>>>` without the nonce stay untouched.

## Rendering contract

- `TranslationAccessory` renders the translation inside a single block wrapper
  (`.vc-st-translation`) using `Parser.parse(translation, true, { channelId, allowHeading,
  allowList, allowLinks, allowEmojiLinks })`, memoized by translation and channel id.
- The wrapper also receives Discord's native `markup` and `messageContent` classes resolved
  through `findCssClassesLazy` (mirroring Vencord's `HistoryModal`), so native rules style
  headings, lists, bold/italic and inline code. Scoped fallback CSS keeps `ul`/`ol` spacing
  and disc bullets, nested `ul ul` circles, `h1`-`h3` sizes/weights and bordered inline
  `code` (excluding `pre > code`) legible if a reset overrides the native classes.
- The accessory is a flex row (`align-items: flex-start`) with a non-shrinking decorative
  icon (`aria-hidden`) and a `min-width: 0` content column, so parsed Markdown fragments are
  never direct flex children.
- The Original toggle is gone; the card keeps Dismiss, Retry, source language metadata and
  the missing-placeholder warning. Live states use `role="status"`/`aria-live="polite"` and
  `aria-busy`; errors use `role="alert"`/`aria-live="assertive"`.

## Store contract

- `core/store.ts` is per-message: `subscribe(messageId, listener)` notifies only listeners of
  the message whose state was published or cleared. Snapshot iteration allows unsubscribing
  during notification.

## Cache contract

- Key: hash of `content`, `targetLanguage`, `provider` and `model`, plus `messageId` when it
  is stable. Editing a message changes `content` and therefore the key.
- Outgoing auto-translation is keyed by content, never by message id (the id is not stable
  before send).
- LRU with a maximum of 200 entries and a 30-minute TTL. Memory only.

## Invariants

- `definePlugin.name === "SmartTranslate"`.
- All five entry points remain registered.
- No dependency added to Vencord's `package.json`.
- `core/` never imports `@webpack/common`, React, the DOM or Vencord aliases.
