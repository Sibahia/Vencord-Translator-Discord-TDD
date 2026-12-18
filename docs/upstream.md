# Upstream tracking

## Verified snapshot

`vencord.lock.json` pins:

- repository: `Vendicated/Vencord`
- ref: `main`
- commit: `69557744dcd57933f60172bb725d8967eb2b1b9f` (2026-12-17)
- per-file blob SHAs for `src/plugins/translate/*`

Bump from `a2725546` to `69557744` on 2026-12-17: upstream advanced 4 commits touching
8 files (`constants.ts`, `extensions.ts`, `plugins/_api/badges`, `plugins/betterFolders`,
`plugins/betterYoutubeEmbeds.desktop`, `webpack/common/utils.ts`); none of the tracked
`src/plugins/translate/*` files changed, so the blob SHAs and the plugin adaptation are
unchanged.

Verified facts that differ from older design notes:

| Claim | Reality |
| --- | --- |
| `settings.ts` | upstream is `settings.tsx` (it renders a component) |
| `Toasts.show(...)` | current code uses `showToast({ text, variant })` |
| `MessageStore.getMessages` returns an array | it returns `ChannelMessages`; use `._array` / `.get(id)` |
| lint is ESLint | Vencord runs `oxlint` (`pnpm lint`) |
| `translate(kind, text)` has context | the upstream signature has no message id; ids must be threaded |
| Vencord requires pnpm 10 | `packageManager` is `pnpm@12.15.0`, Node >= 22 |
| `onBeforeMessageSend(_, message)` gives a full `Message` | it gives a pre-send `MessageObject` with no `id`/`channel_id`; read the `channelId` argument and mutate `message.content` |
| userplugins cannot ship a native helper | they can: the native build globs `src/userplugins/*/native.ts` and registers `pluginHelpers.SmartTranslate` |
| text colours use `--text-normal` | current themes/Vencord use `--text-default`, `--text-muted`, `--text-subtle`, `--text-link` and `--status-*`; legacy tokens can equal the background |

## Drift procedure

```bash
pnpm upstream
```

The script downloads `vencord.lock.json` from GitHub, compares blob SHAs, and prints a diff
summary. If upstream changed:

1. Read the changed upstream files (only the ones that changed).
2. Update the adaptation in `plugin/src/smartTranslate`.
3. Update `vencord.lock.json` with the new commit, date and SHAs.
4. Note behavioral changes in this file.
5. Run the full verification matrix before merging.

## Why the copy exists

Vencord gitignores `src/userplugins`, so a plugin placed there is invisible to git. This
repository is the canonical source; `scripts/sync-to-vencord.mjs` copies it into a checkout.

## Upstream review checklist

- `definePlugin` option names and shapes
- `settings` API (`definePluginSettings`, `OptionType`, visibility checks)
- `MessageStore` / `UserStore` / `ChannelStore` access patterns
- context menu patch helpers and `messagePopoverButton` shape
- `onBeforeMessageSend` semantics and timing
- native IPC helper naming (`VencordNative.pluginHelpers.SmartTranslate`)
- build globbing of `userplugins` and typecheck inclusion
