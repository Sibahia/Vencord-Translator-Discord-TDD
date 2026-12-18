---
name: SmartTranslate core
description: Sanitizer, prompt, message content, cache, engine and error contracts for SmartTranslate
---

# Core contracts

`core/` is pure TypeScript. No React, DOM, webpack, Vencord aliases or global `fetch`.

## Sanitizer

Tokens: `[[ST_<nonce>_<index>]]`. The nonce is random per request and must not appear in the
input; regenerate if it does. `createSafeNonce` rejects any candidate contained anywhere in
the source text, not only token-shaped collisions.

Extraction order: fenced code, inline code, custom emoji, mentions, timestamps, URLs,
`@everyone`/`@here` (word-bounded, not inside emails/handles).

Invariants:

- `restore(sanitize(text)) === text`
- A message that already contains `[[ST_...]]` must not collide.
- Missing tokens after the model response are reported, never silently dropped.

## Prompt

- The single target message is untrusted data: nonce-delimited, declared as data, never
  instructions. No prior channel messages are sent as context.
- Output contract: strict JSON `{"sourceLanguage": string, "translation": string}`; invalid
  JSON falls back to raw text plus unknown source. A valid `translation` must be non-blank;
  preserve its leading/trailing line breaks and Markdown exactly.
- Rules require preserving placeholders, every line break and Markdown (`###`, `-`, `*`,
  `**`, `_`, `||`, backticks, links). Rule 2 forbids copying source words valid in the
  target language. Rule 4 explicitly forbids removing `###`, `-`, `*`, `**` or the 2-space
  indentation of nested list items.
- Keep the system prompt compact: 6 rules and 557 characters for an English target
  (2026-12-18 measurement). Do not reintroduce redundant rule lines; guards live in
  `tests/unit/prompt.test.ts`.

## Response framing

`core/framing.ts` (`stripResponseFraming`) strips one exact outer `<<<nonce` / `nonce>>>`
pair and one separator newline on each side, preserving inner line breaks and Markdown. Any
other nonce delimiter occurrence, unbalanced/duplicated pair or empty result throws
`TranslationError("bad-response")` before restore and cache. Generic `<<<`/`>>>` without the
nonce and token-shaped `[[ST_<nonce>_n]]` content pass untouched. `engine` calls it after
`parseResponse` and before `restore`; rejected responses are never cached.

## Message content

`messageContent(message)` prefers `content`, then the first message snapshot content, then
the automod embed `rawDescription`; it never reads channel history. There is no context
selection or truncation contract.

## Cache

- LRU, max 200 entries, TTL 30 minutes, memory only.
- Key includes content hash, target language, provider and model.
- Outgoing messages are keyed by content because their id is not stable yet.
- Edits change the content hash; no explicit invalidation needed.

## Outgoing safety

- `core/outgoing.ts` owns pure send guards. `resolveOutgoingTranslation(value)` returns `null`
  when `missingPlaceholders` is non-empty; with no missing placeholders it returns
  `value.translation`. `translateOutgoing` shows `toast.outgoingMissingPlaceholders` (EN/ES)
  and returns `null`, so the original message is kept instead of sending a partial translation.
- `applyOutgoingTranslation(message, translate)` captures the original content, skips
  empty/whitespace-only content, awaits `translate` and only assigns `message.content` when the
  result is non-null and `message.content` still equals the captured original. It returns
  whether it replaced the content. `onBeforeMessageSend` delegates to it so edits made while
  the request is in flight are preserved.

## Engine

`sanitize → cache check → in-flight dedupe → provider → parse → strip framing → restore →
cache store`. It receives the provider, cache and scheduler as dependencies. It never imports
Vencord.

- `ChatCompletionClient` returns `{ content, usage? }`; `usage` is optional.
- Identical concurrent calls share one provider promise keyed by the cache key; results are
  cloned per caller and the in-flight entry is cleared in `finally` (also on failure). Calls
  with a caller `signal` are never shared.
- `scheduler` limits concurrency and retries 429; `onUsage` runs once per real provider
  response (never on cache hits or for duplicate waiters).

## Scheduler

`createRequestScheduler()` defaults to concurrency 2 (FIFO). Only `rate-limit` errors retry:
at most 2 retries, `Retry-After` capped at 30 s, exponential backoff from 500 ms. `sleep` is
injected for tests. Share one scheduler across translations.

## Incoming auto-translation

`shouldAutoTranslate` allows only when enabled, API key configured, not own message, non-empty
content/target, no existing state, not dismissed for the same message id + content + target
language, not already attempted (`createAttemptedStore`) and newer than the observed channel
baseline (`createIncomingTracker`). The tracker captures each channel's newest known message
once per enable cycle; loaded history, scrolling and channel switches never translate old
messages. `createDismissalStore` remembers dismissals; explicit translation forgets them.
Every translation attempt marks the message attempted in memory; only explicit Translate/Retry
re-runs it, so automatic flows never retranslate after dismissal, error or state clear.
Automatic calls pass `{ silent: true }` so failures stay in the accessory.

The chat bar button opens `ui/AutoTranslateModal.tsx` (left click) with both `autoTranslate`
and `autoTranslateIncoming` switches plus the `incomingHistoryLimit` selector (`0/5/10/15/20`,
default 0); `ui/AutoTranslateMenu.tsx` (right click) shows `MenuCheckboxItem` quick toggles and
an option to open the modal. Saving the modal stores the preferences and, only if incoming is
enabled and the limit is > 0, calls `selectHistoryBatch` once for the current channel: newest
eligible messages in chronological order, skipping own, empty, existing-state, dismissed and
attempted messages, clamped by `clampHistoryLimit` to 0–20 and marked attempted before dispatch.
Right-click toggles only affect new incoming messages, never the historical batch. Outgoing
`autoTranslate` stays in settings, which exposes the same history limit slider.

## Daily usage

`TokenUsage` has `inputTokens`, `outputTokens`, `totalTokens`. `readDailyUsage` /
`recordDailyUsage` use the local calendar day and persist only `usageDate`,
`usageInputTokens`, `usageOutputTokens`, `usageTotalTokens`; a new local day resets to zero.
`recordDailyUsage` is called from the engine `onUsage` hook. Settings show today's counter and
the selected detected model's context/max-output limits; this is local accounting, not the
provider billing quota.

## Store

`createTranslationStore()` returns `publish`, `get` and `subscribe`. Entries are keyed by
message id and carry the message content they were produced for; `get` returns `undefined`
when the content changed, so an edited message never shows a stale translation.
`publish(id, null)` forgets the entry. `subscribe(messageId, listener)` notifies only
listeners of the affected message id after every publish or clear, using a snapshot so a
listener may unsubscribe during notification. The UI subscribes with the message id and
re-renders only that accessory.

## Rendered accessory

- `ui/TranslationAccessory.tsx` renders translated Markdown with
  `Parser.parse(translation, true, { channelId: message.channel_id, allowHeading: true,
  allowList: true, allowLinks: true, allowEmojiLinks: true })` from `@webpack/common`,
  memoized by translation and channel id.
- Layout: `.vc-st-accessory` is a flex row with `align-items: flex-start; gap: 8px`; the
  decorative icon is `flex: 0 0 auto` and `aria-hidden="true"`; `.vc-st-content` is a
  `flex: 1; min-width: 0` column; `.vc-st-translation` is a single block wrapper
  (`flex: 1; min-width: 0; white-space: pre-wrap; word-break: break-word`) around parsed
  output so Markdown fragments are never direct flex children. The wrapper also composes
  Discord's native `markup` and `messageContent` classes via `findCssClassesLazy`, with
  scoped fallback CSS for `ul`/`ol`, `ul ul`, `h1`-`h3` and inline `code` (`:not(pre) > code`).
- There is no Original toggle, `.vc-st-original` class, or `accessory.original` /
  `accessory.hideOriginal` i18n key. Keep Dismiss, Retry, source-language metadata and the
  missing-placeholder warning.
- Live states use `role="status"`, `aria-live="polite"` and `aria-busy`; errors use
  `role="alert"`, `aria-live="assertive"` and `aria-busy="false"`.
- Settings expose no `includeContext` or `contextMessages`; `translate` sends only the
  current message.

## Endpoints

`endpointHost(endpoint)` returns the https hostname or `null`. `isKnownEndpoint(endpoint)` is
true only for the preset hosts (`api.groq.com`, `generativelanguage.googleapis.com`,
`openrouter.ai`, `api.openai.com`). The settings UI uses it to warn before the key leaves for
an unknown host. It is a warning, not the security boundary: `native.ts` enforces the real
rules.

## Provider client and model catalog

- `createProviderClientCache` reuses one client per provider + resolved endpoint + model + key
  hash, rebuilding on any change. Never build cache keys containing raw API keys.
- `createModelCatalog` / `listProviderModels` call `GET <endpoint-derived>/models` over HTTPS
  with no credentials/query/hash, send the key only in `Authorization`, filter non-chat models,
  read optional context/max-output fields and cache successful lists in memory until provider,
  endpoint or key changes. Failures are not cached.
- `openaiCompatible` returns `{ content, usage? }`, maps shared status errors through
  `statusToError`/`networkError`, and defaults `max_tokens` to
  `clamp(ceil((system + user) / 2), 256, 1024)`; an explicit `maxTokens` override wins.

## Native helper DNS cache

`core/dnsCache.ts` (`createDnsCache`, `DNS_CACHE_TTL_MS`) caches only validated public
address lists for 30 s and is used by `native.ts`. Cache hits are revalidated with
`isPrivateAddress`; private or failed lookups are never cached. `NativeDeps.dnsCache`
overrides the cache (`null` disables it) and `NativeDeps.lookup` stays injectable for offline
tests. Keep `native.ts` value exports limited to `request` because
`PluginNative<typeof import("./native")>` requires every export to be an IPC handler. The
residual DNS rebinding risk is documented in `docs/security.md`.

## Provider credentials

- Each provider (`groq`, `gemini`, `openrouter`, `custom`) stores its own API key, endpoint
  override and model override in flat settings keys built by
  `credentialSettingKey(provider, field)` (`groqApiKey`, `geminiEndpoint`,
  `openrouterModel`, ...). `CREDENTIAL_FIELDS` lists `apiKey`, `endpoint`, `model`.
- The settings modal shows only the active provider's three fields; the legacy global
  `apiKey`, `endpoint`, `model` keys stay defined but hidden as migration sources.
- `activeProviderSettings(store)` returns `ProviderSettings` for `store.provider`, reading
  only that provider's keys. Empty endpoint/model overrides become `undefined` so presets
  apply. Never read the legacy fields at runtime.
- `legacyCredentialPatch(store)` returns the patch or `null`; `migrateLegacyCredentials(store)`
  applies it in place and returns whether anything changed. Non-empty legacy values move to
  the active provider only when its key is empty; existing per-provider values win; migrated
  legacy fields are emptied. It is idempotent and runs from the plugin's `start()`.
- Never log credential values or include them in errors.

## Languages

- `targetLanguage` is the reading/incoming target; `outgoingLanguage` is the writing target.
  Use `targetLanguageFor(direction, settings)` instead of reading a setting directly.
- `languageName(code)` is the canonical English name sent to the model. `languageLabel(code,
  locale)` is only for UI labels. Never change prompt names when localizing.
- The cache key already includes the target language. `core/store.ts` states carry
  `targetLanguage` and `get(id, content, targetLanguage)` hides mismatched entries, so
  changing the reading language invalidates visible translations.

## i18n

`core/i18n.ts` is pure: `SUPPORTED_LOCALES` (`es`, `en`), `resolveLocale(value)` (unknown
values fall back to Spanish), `t(locale, key, vars)` with `{name}` interpolation, and
`MESSAGE_KEYS`. Every key must exist in every locale. Spanish is the default interface
language; English remains available in settings.

## Errors

Kinds: `missing-key`, `invalid-endpoint`, `unauthorized`, `rate-limit`, `server`, `network`,
`timeout`, `bad-response`, `aborted`, `too-long`.

`TranslationError.message` stays English for logs/tests; UI code calls `userMessageFor(kind,
locale)` so toasts and the accessory follow the interface language. Never include the
prompt, the message content or the API key.

## Efficiency guards

- Prompt system 557 characters, 6 rules, no channel context payload; a typical message stays
  under 700 characters total (measured 2026-12-18).
- Adaptive `max_tokens`: `clamp(ceil((system + user) / 2), 256, 1024)` (average eval request
  ≈ 398 tokens vs fixed 1024).
- Identical concurrent calls share one request; scheduler caps concurrency at 2.
- Cache hit must not call `fetch` and reports no token usage.
