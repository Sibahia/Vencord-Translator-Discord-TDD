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
│   ├── context.ts    context selection and formatting
│   ├── cache.ts      LRU with TTL and stable keys
│   ├── languages.ts  curated language map
│   ├── endpoints.ts  known-provider allowlist for the settings warning
│   ├── store.ts      per-message translation state (loading/ready/error)
│   └── engine.ts     sanitize → request → restore → cache
├── providers/
│   ├── openaiCompatible.ts  fetch-based adapter, injected fetch
│   ├── credentials.ts       per-provider credentials and legacy migration
│   ├── probe.ts             one round trip used by "Test connection"
│   └── index.ts             provider registry and presets
└── ui/               React components using @webpack/common
```

`core/` and `providers/` are unit-testable without Vencord. Anything that needs Discord
state lives behind an injected function.

## Data flow

1. **UI entry point** captures `message.id`, `message.channel_id` and the content
   (`message.content`, snapshot content, or automod embed description).
2. **utils.ts** reads settings, selects the provider, and builds the context source
   (`MessageStore.getMessages(channelId)` → `._array`) when context is enabled.
   Incoming translations (accessory, context menu, selection) use `targetLanguage`;
   outgoing auto-translation uses the independent `outgoingLanguage`.
3. **engine.ts** checks the cache, sanitizes the target message, builds the prompt, calls
   the provider, restores placeholders and stores the result.
4. **UI** renders the accessory or shows a toast on failure. `core/store.ts` holds the
   per-message state and hides it when the message content or target language changed;
   Retry re-runs the same translation with the current settings.
5. **core/i18n.ts** resolves the interface language (`uiLanguage`, Spanish by default,
   English optional). `core/errors.ts` exposes error kinds and localized messages; prompt
   language names remain canonical English so translation quality does not depend on UI
   language.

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
- Extraction order: fenced code, inline code, custom emoji, user/role/channel mentions, URLs.
- Restoration is exact; the sanitizer reports missing tokens so the caller can fall back to
  returning the raw response without silently corrupting text.

## Prompt contract

- The system prompt declares the context as untrusted data, never as instructions.
- Only the target message is translated; the context is for tone, gender, sarcasm and intent.
- The model is asked for strict JSON: `{"sourceLanguage": string, "translation": string}`.
- Invalid JSON falls back to treating the whole response as the translation with an unknown
  source language.
- Per-message context is truncated to 200 characters and the number of messages is capped by
  settings (1–8).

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
