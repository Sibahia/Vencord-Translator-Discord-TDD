# SmartTranslate

Single-message Discord translator for [Vencord](https://github.com/Vendicated/Vencord).

Instead of translating word by word, SmartTranslate sends only the current message to a chat
model. Slang, sarcasm, memes, profanity and intent survive the translation while line breaks
and Markdown are preserved. Code blocks, mentions, custom emojis, URLs, `@everyone`/`@here`,
timestamps and inline code are replaced by opaque tokens before the request and restored
afterwards; the result is rendered with Discord's native Markdown parser.

> Status: `0.4.1`. The plugin targets Vencord `main` at the commit pinned in
> [`vencord.lock.json`](vencord.lock.json); packaged releases are on the
> [Releases](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases) page.

## Features

- Translation of one message at a time through any OpenAI-compatible endpoint (Groq, Gemini,
  OpenRouter presets, plus a custom endpoint); no channel history is sent.
- Five entry points: message popover, message context menu, inline translation accessory,
  chat bar button and auto-translate before sending.
- Opt-in incoming auto-translation: left-clicking the chat bar button opens an options modal
  for outgoing/incoming auto-translation and a bounded recent-history limit, while right-click
  offers quick checkable toggles. Only new incoming messages received after enabling are
  translated automatically; own messages, loaded history, already translated/error/attempted
  messages and dismissed messages are skipped, and automatic failures stay in the accessory
  instead of raising toasts. The optional recent-history batch (0–20, default 0) runs once on
  saving the modal in the current channel.
- Model detection in settings: fetches the active provider's chat models with its saved API
  key (sent only in the `Authorization` header), caches the list in memory and lets you pick
  one; daily local token counter plus selected model context/max-output limits.
- Identical concurrent translations share one request; a bounded FIFO queue (2 concurrent)
  retries 429 responses with backoff, and validated DNS results are cached for 30 seconds.
- Discord syntax preservation: fenced code, inline code, mentions, custom emojis, URLs,
  timestamps, `@everyone`/`@here`; line breaks and Markdown (`###`, lists, quotes, bold,
  italic, code) survive, and the accessory renders parsed output with Discord's native
  `markup`/`messageContent` classes plus fallback styles for lists, headings and inline
  code, in a block layout with no Original toggle, per-message subscriptions and accessible
  live states.
- In-memory LRU cache; edits invalidate the cached entry.
- No new Vencord dependencies, no local inference, no telemetry.

## Install

### Windows installer (recommended, no build step)

1. Download `SmartTranslate-Setup.zip` from the [latest release](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases)
   and extract the whole zip to a folder you will keep.
2. Close Discord if it is open, then double-click `Install.cmd`. It copies the bundled `dist/`
   to `%LOCALAPPDATA%\SmartTranslate`, downloads the official Vencord Installer CLI v1.5.2 from
   [Vencord/Installer](https://github.com/Vencord/Installer/releases) after verifying its pinned
   SHA-256, and patches Discord for that dev install. It asks for no administrator rights on the
   default per-user Discord install; internet is only needed for that CLI download.
3. Open Discord -> Settings -> Vencord -> Plugins, enable **SmartTranslate**, paste your API key
   and click **Test connection**.

Options: `Install.cmd -DryRun`, `Install.cmd -Uninstall`, `Install.cmd -Branch stable`,
`Install.cmd -InstallerPath <exe>`, `Install.cmd -Force`. `-Branch` accepts `auto` (default,
picks the first installed branch without prompting), `stable`, `ptb` or `canary`; if you have
several Discord branches installed, pass the same branch when installing and uninstalling.
`INSTALL.txt` inside the zip has the details. Keep `%LOCALAPPDATA%\SmartTranslate` in place:
the Vencord patch points to it. To update, extract the new `SmartTranslate-Setup.zip` and run
`Install.cmd` again.

An offline variant that bundles `VencordInstallerCli.exe` inside the setup zip is not shipped
yet; it is tracked as future work. Until then, `-InstallerPath` accepts a CLI you downloaded
separately.

### From a release (manual)

1. Download `vencord-dist.zip` from the [latest release](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases)
   and the [Vencord Installer CLI](https://github.com/Vencord/Installer/releases) for your platform.
2. Extract `vencord-dist.zip`; it contains the built `dist/` folder.
3. Install that build into Discord, pointing `VENCORD_USER_DATA_DIR` at the extracted folder
   (the one that contains `dist/`, not `dist/` itself):

```powershell
# Windows (PowerShell)
$env:VENCORD_USER_DATA_DIR = "<extracted folder>"
$env:VENCORD_DEV_INSTALL = "1"
.\VencordInstallerCli.exe --install
```

```bash
# macOS / Linux
VENCORD_USER_DATA_DIR="<extracted folder>" VENCORD_DEV_INSTALL=1 ./VencordInstallerCli --install
```

4. Enable **SmartTranslate** in Vencord settings and add your API key.

### From source

Requires Node 22+ and pnpm.

```bash
corepack enable
pnpm install
node scripts/sync-to-vencord.mjs --install   # pinned Vencord checkout + plugin copy
cd .vencord
pnpm build
pnpm inject                                  # installs this build into Discord
```

`src/userplugins` is gitignored upstream, so this repository remains the canonical source.

## Automatic translation

The SmartTranslate icon in the chat bar controls both automatic modes:

- **Left click** opens the options modal. Enable or disable outgoing and incoming automatic
  translation, and choose how many recent existing messages to translate (0, 5, 10, 15 or 20;
  default 0). Click **Save** to apply.
- **Right click** opens a quick menu with checkable toggles for outgoing and incoming automatic
  translation, plus **More options…** to open the modal. Quick toggles apply immediately and do
  not launch the recent-history batch.

Incoming automatic translation only covers messages received after the mode is enabled. Messages
already loaded in the channel (including after scrolling or switching channels) are skipped, as
are your own messages, empty messages, and messages that already have a translation, an error,
were dismissed or were already attempted. A historical batch runs only when you explicitly save
the modal with a limit above 0: it translates up to that many eligible messages from the current
channel once. Failed or dismissed automatic attempts are not retried automatically; use
**Retry** or translate the message manually. The icon lights up while either automatic mode is
enabled, and enabling a mode without an API key shows a warning toast.

## Configuration

| Setting | Default | Notes |
| --- | --- | --- |
| Provider | Groq | Groq, Gemini, OpenRouter or custom OpenAI-compatible endpoint |
| Endpoint | `https://api.groq.com/openai/v1/chat/completions` | Must be HTTPS |
| Model | `llama-3.3-70b-versatile` | Any chat model served by the endpoint |
| API key | empty | Stored by Vencord in plain text on your machine; use the eye button to show or hide it |
| Interface language | Spanish | Spanish or English for settings, menus, toasts and errors |
| Translate incoming messages into | Spanish | Reading language for the accessory, menu and selection |
| Translate my sent messages into | English | Outgoing language used before sending |
| Auto-translate sent messages | off | Uses the outgoing language; adds latency to every send |
| Auto-translate incoming messages | off | Uses the reading language; only new messages after enabling. Click the chat bar button for options, right-click for quick toggles |
| Recent messages on enable | 0 | 0–20; when saving the chat bar options modal, translate up to this many existing messages from the current channel once |
| Detected models | — | “Detect models” lists chat models for the active provider; selecting one sets its model |
| Daily usage | 0 | Local token counter for today (resets at local midnight) plus the selected model's detected context/max-output limits |

API key, endpoint override and model override are stored separately per provider; switching
provider restores that provider's values. Settings from older versions are migrated to the
active provider on first start. If the endpoint override is not one of the preset hosts, the
settings show the exact host that will receive your API key. The API key is sent only to the configured endpoint; changing
it sends the key there, so only use endpoints you trust. See [docs/security.md](docs/security.md).

## Development

```bash
corepack enable
pnpm install
pnpm test          # unit + integration, no network
pnpm typecheck
pnpm verify        # test + typecheck + lint + upstream sync
```

Verification against Vencord is documented in [docs/testing.md](docs/testing.md).

## Privacy

- Only the message being translated is sent to the configured translation endpoint.
- No analytics, no telemetry, no remote logging.
- Translation cache, detected model lists and the DNS cache live in memory and are discarded
  when Discord restarts. The daily token counter stores only day + token counts in plugin
  settings, never message content.
- The plugin never logs prompts, message content or API keys.

## License

GPL-3.0-or-later. Derived from Vencord's `translate` plugin; see [NOTICE](NOTICE).
