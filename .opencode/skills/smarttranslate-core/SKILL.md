---
name: SmartTranslate core
description: Sanitizer, prompt, context, cache, engine and error contracts for SmartTranslate
---

# Core contracts

`core/` is pure TypeScript. No React, DOM, webpack, Vencord aliases or global `fetch`.

## Sanitizer

Tokens: `[[ST_<nonce>_<index>]]`. The nonce is random per request and must not appear in the
input; regenerate if it does.

Extraction order: fenced code, inline code, custom emoji, mentions, URLs.

Invariants:

- `restore(sanitize(text)) === text`
- A message that already contains `[[ST_...]]` must not collide.
- Missing tokens after the model response are reported, never silently dropped.

## Prompt

- Context is untrusted data: delimited, declared as data, never instructions.
- Only the target message is translated.
- Output contract: strict JSON `{"sourceLanguage": string, "translation": string}`; invalid
  JSON falls back to raw text plus unknown source.
- Context entries: `author: content`, 200 characters max, count capped by settings.

## Context

`selectContext(messages, targetId, limit)` keeps the messages before the target, drops empty
content, truncates each entry and preserves order. If the target is missing, keep the last N.

## Cache

- LRU, max 200 entries, TTL 30 minutes, memory only.
- Key includes content hash, target language, provider and model.
- Outgoing messages are keyed by content because their id is not stable yet.
- Edits change the content hash; no explicit invalidation needed.

## Engine

`sanitize → cache check → provider → restore → cache store`. It receives the provider, cache
and context as dependencies. It never imports Vencord.

## Store

`createTranslationStore()` returns `publish`, `get` and `subscribe`. Entries are keyed by
message id and carry the message content they were produced for; `get` returns `undefined` when
the content changed, so an edited message never shows a stale translation. `publish(id, null)`
forgets the entry. Listeners are notified after every publish, including a clear; a listener may
unsubscribe during notification.

## Endpoints

`endpointHost(endpoint)` returns the https hostname or `null`. `isKnownEndpoint(endpoint)` is
true only for the preset hosts (`api.groq.com`, `generativelanguage.googleapis.com`,
`openrouter.ai`, `api.openai.com`). The settings UI uses it to warn before the key leaves for
an unknown host. It is a warning, not the security boundary: `native.ts` enforces the real
rules.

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

- Request payload under 2 000 characters for typical messages.
- Context messages capped by settings (1–8) and truncated to 200 characters.
- Cache hit must not call `fetch`.
