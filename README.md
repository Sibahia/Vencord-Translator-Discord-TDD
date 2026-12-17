# SmartTranslate

Context-aware Discord translator for [Vencord](https://github.com/Vendicated/Vencord).

Instead of translating word by word, SmartTranslate sends the recent channel messages as
*tone context* to a chat model and translates only the target message. Slang, sarcasm,
memes, profanity and intent survive the translation. Code blocks, mentions, custom emojis
and URLs are replaced by opaque tokens before the request and restored afterwards.

> Status: `0.3.0`. The plugin targets Vencord `main` at the commit pinned in
> [`vencord.lock.json`](vencord.lock.json); packaged releases are on the
> [Releases](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases) page.

## Features

- Contextual translation through any OpenAI-compatible endpoint (Groq, Gemini, OpenRouter
  presets, plus a custom endpoint).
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
- Discord syntax preservation: code blocks, inline code, mentions, custom emojis, URLs.
- Bounded context (configurable message count and per-message truncation) with an
  in-memory LRU cache; edits invalidate the cached entry.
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
| Include context | on | Recent channel messages used as tone context |
| Context messages | 4 | 1–8 |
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

- Message content is sent to the configured translation endpoint only.
- No analytics, no telemetry, no remote logging.
- Translation cache, detected model lists and the DNS cache live in memory and are discarded
  when Discord restarts. The daily token counter stores only day + token counts in plugin
  settings, never message content.
- The plugin never logs prompts, message content or API keys.

## License

GPL-3.0-or-later. Derived from Vencord's `translate` plugin; see [NOTICE](NOTICE).
