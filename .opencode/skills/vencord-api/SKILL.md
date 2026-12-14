---
name: Vencord API
description: Vencord plugin hooks, settings, aliases, native IPC and verified upstream pitfalls
---

# Vencord plugin API

Always verify against the pinned checkout (`pnpm sync`, then `.vencord/src/plugins/...`) or
`docs/upstream.md`. Never answer from memory.

## Entry points (all must stay registered)

```ts
definePlugin({
    name: "SmartTranslate",
    description,
    tags: ["Chat", "Utility"],
    authors,
    settings,
    contextMenus: { message: messageCtxPatch },
    messagePopoverButton: { icon, render(message) { ... } },
    renderMessageAccessory: props => <TranslationAccessory message={props.message} />,
    chatBarButton: { icon, render },
    async onBeforeMessageSend(_, message) { ... }
});
```

- `renderMessageAccessory` must skip `props.isMessageSnapshot`.
- `onBeforeMessageSend` mutates `message.content`; it runs before the id is stable.
- `contextMenus.message` receives `{ message }`; patch near `copy-text` with
  `findGroupChildrenByChildId`.

## Message content

```ts
message.content
    || message.messageSnapshots?.[0]?.message.content
    || message.embeds?.find(e => e.type === "auto_moderation_message")?.rawDescription
    || "";
```

## Settings

`definePluginSettings` comes from `@api/Settings`, `OptionType` from `@utils/types`.
Supported types: STRING, NUMBER, BIGINT, BOOLEAN, SELECT, SLIDER, COMPONENT, CUSTOM.
Visibility checks are the second argument: `{ key: { hidden() { ... } } }`.

## Stores

- `MessageStore.getMessages(channelId)` returns `ChannelMessages`, not an array: use `._array`
  or `.get(id)`.
- `UserStore.getUser(id)`, `ChannelStore.getChannel(id)`.
- Toasts: `showToast({ text, variant })` where variant is `"critical" | "success" | ...`.

## Native helper

- File `native.ts`, exported functions are exposed as
  `VencordNative.pluginHelpers.SmartTranslate.<fn>` (plugin name, not folder).
- Guard with `IS_WEB`; helpers do not exist on web.
- The build globs `plugins` and `userplugins`, so the helper is included for userplugins too.
- The helper resolves the hostname with `node:dns` and rejects private addresses before
  fetching; tests inject `NativeDeps.lookup` instead of resolving a real hostname.

## Types

Import Discord types from `@vencord/discord-types` only in renderer code. `core/` uses
structural interfaces so it compiles without Vencord.

## Known traps

- `settings.ts` is wrong: upstream uses `settings.tsx`.
- `Toasts.show(...)` is outdated: use `showToast`.
- Lint is `oxlint`; GPL headers are enforced by a lint rule.
- `src/userplugins` is gitignored upstream: this repository is the source of truth.
