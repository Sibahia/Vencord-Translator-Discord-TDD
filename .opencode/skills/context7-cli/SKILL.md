---
name: Context7 CLI
description: Fetch current library documentation with the ctx7 CLI instead of relying on training data
---

# Context7 CLI

Use this for library and framework API questions (Vitest, TypeScript, React, Vencord's
bundled toolchain). Do **not** use it for this repository or for Vencord plugin APIs: those
come from the `vencord` reference and `docs/upstream.md`.

No MCP server is required. The CLI is invoked with `npx`:

```bash
npx ctx7@latest search "vitest coverage thresholds" --library Vitest
npx ctx7@latest library react
npx ctx7@latest docs /vitest-dev/vitest "workspace projects"
npx ctx7@latest code /vitest-dev/vitest "coverage.thresholds" -F
```

Rules:

- Prefer `search` when the library is unknown, `docs` when the ID is known, `code` for
  exact symbols.
- Add `--json` when the output must be parsed; otherwise read the prose.
- One query per concept. Do not paste large documentation blobs into the conversation;
  summarize the rule and cite the library ID.
- The CLI needs network access. If it asks for credentials or a login, stop and ask the
  user; do not invent a key.
- Documentation is advisory. This repository's pinned `vencord.lock.json` and its tests win
  on any conflict.
