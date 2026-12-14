# P3 — feedback and recovery

## Objective

Make a failed translation recoverable and make a broken configuration diagnosable without
opening DevTools: an inline retry on the error accessory and a "Test connection" button in the
plugin settings. The translation state store moves into `core/` so its transitions are covered
by unit tests instead of living untested in the Vencord-facing module.

## Scope

- `core/store.ts` (new): translation state store (`publish`, `get` gated by message content,
  `subscribe`, `clear`). Pure, no React or Vencord imports.
- `providers/probe.ts` (new): one round trip against the configured provider, injected client.
- `utils.ts`: use the store, add `retryTranslation` and `testConnection`.
- `ui/TranslationAccessory.tsx`: Retry button in the error state.
- `settings.tsx`: `OptionType.COMPONENT` with a "Test connection" button.
- Out of scope: per-channel languages, modal translation, new settings keys, prompt changes.

## Acceptance tests

- `tests/unit/store.test.ts`: loading → ready transition, content-change invalidation, clear,
  notification on publish and clear, unsubscribe, unsubscribe during notification.
- `tests/unit/probe.test.ts`: exactly one request, trimmed result, `TranslationError` propagation.
- Existing suite stays green; `core/` and `providers/` remain free of Vencord imports.

## Contracts

- `TranslationState` and `TranslationStore` move to `core/store.ts`; `utils.ts` re-exports the
  helpers it already exported so the UI import surface does not change.
- No new settings keys; the connection test uses the current provider settings.

## Risks

- A throwing subscriber could abort a publish (accepted: subscribers are internal).
- The connection test spends one request; the button is manual only.

## Verification

`pnpm verify` (test, typecheck, lint, upstream); `.vencord` `pnpm test:ts`, `pnpm lint`,
`pnpm buildStandalone --dev`.
