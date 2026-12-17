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
- `ChatBarButton` accepts `onContextMenu` (verified in `.vencord/src/api/ChatButtons.tsx`). For
  right-click quick menus use `ContextMenuApi.openContextMenu(event, () => <Menu.Menu ...>)`
  with `Menu.MenuCheckboxItem`/`Menu.MenuItem` and `onClose={ContextMenuApi.closeContextMenu}`;
  call `event.preventDefault()` in the handler.
- For option dialogs use `openModal(modalProps => <Modal {...modalProps} title=... subtitle=...
  actions={[...]} />)` from `@webpack/common`; `RenderModalProps` comes from
  `@vencord/discord-types`. `Switch` is available from `@components/Switch`.
- `ChatBarButtonFactory` receives `{ channel }` (`ChatBarProps`); render it as a JSX component,
  so hooks (`useEffect`/`useState` from `@webpack/common`) are valid inside the factory as long
  as they run before any early `return null`.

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
`hidden()` and `disabled()` are called with `this = definedSettings`, so
`hidden() { return this.store.provider !== id; }` can show one provider's settings at a time.
Hidden settings still persist and their `default` resolves lazily on first read.
`settings.use()` without arguments subscribes to the plugin's settings prefix, useful for
components that read dynamic keys. `settings.use(["key1", "key2"])` returns an object with just
those keys. `OptionType.SLIDER` takes `markers: number[]`, `default` and optional
`stickToMarkers`; setting `onChange` runs when the value changes from the settings UI, which
is where side effects such as refreshing a channel baseline belong. `SelectedChannelStore.getChannelId()`
returns the current channel id.

## Stores

- `MessageStore.getMessages(channelId)` returns `ChannelMessages`, not an array: use `._array`
  or `.get(id)`.
- `UserStore.getUser(id)`, `UserStore.getCurrentUser()?.id` for own-message checks,
  `ChannelStore.getChannel(id)`.
- Toasts: `showToast({ text, variant })` where variant is `"critical" | "success" | ...`.

## Native helper

- File `native.ts`, exported functions are exposed as
  `VencordNative.pluginHelpers.SmartTranslate.<fn>` (plugin name, not folder).
- Guard with `IS_WEB`; helpers do not exist on web.
- The build globs `plugins` and `userplugins`, so the helper is included for userplugins too.
- The helper resolves the hostname with `node:dns` and rejects private addresses before
  fetching; tests inject `NativeDeps.lookup` instead of resolving a real hostname. Validated
  public results are cached for 30 s and revalidated on every hit; tests inject or disable
  `NativeDeps.dnsCache`.

## Types

Import Discord types from `@vencord/discord-types` only in renderer code. `core/` uses
structural interfaces so it compiles without Vencord.

## Themes and localized settings

- Use current Discord/Vencord theme tokens: `--text-default`, `--text-muted`,
  `--text-subtle`, `--text-link`, `--text-danger`, `--status-danger`, `--status-warning`,
  `--status-positive`, `--brand-500`. Do not use legacy `--text-normal`, `--text-positive`
  or `--text-warning`; some themes resolve them to the background colour.
- Localized setting labels/descriptions/options can use getters (`get description() { ... }`)
  reading the current `uiLanguage`. Vencord reads them during render and its settings modal
  re-renders via `useSettings`, so switching language updates the UI without a restart.
- React components that display translated strings must subscribe with
  `settings.use(["uiLanguage", ...])`; non-React callbacks read `settings.store.uiLanguage`
  at call time.

## Known traps

- Never pass `className` (or inline `style`) to Discord's `TextInput` from `@webpack/common`:
  it replaces the component's internal class and the input renders as an unstyled white
  browser `<input>`. Do not re-declare `background`, `border`, `border-radius` or `height` on
  the inner `<input>` either: the native wrapper (`.wrapper_*` in Discord's CSS) already paints
  `--input-background-default`, `--input-border-default`, `--radius-sm`, a 40px min-height and
  the focus ring. Overriding them stacks a second rounded box and pushes the text off the
  wrapper's vertical centre (visible with password dots). Style only layout extras through a
  wrapper selector such as `.vc-st-<name> input { padding-inline-end: 38px }`, and anchor any
  in-field button with `top: 50%; transform: translateY(-50%)`.
- Use Discord's `<Tooltip text={...}>` render-prop (spread `tooltipProps` on the control)
  instead of the HTML `title` attribute, which shows the browser's grey box.
- `settings.ts` is wrong: upstream uses `settings.tsx`.
- `Toasts.show(...)` is outdated: use `showToast`.
- Lint is `oxlint`; GPL headers are enforced by a lint rule.
- `src/userplugins` is gitignored upstream: this repository is the source of truth.
