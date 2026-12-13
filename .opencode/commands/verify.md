---
description: Run the verification matrix and report failures only
agent: build
---

Run the verification matrix for SmartTranslate:

```bash
pnpm test
pnpm typecheck
pnpm lint:repo
node scripts/check-upstream.mjs
```

If `$ARGUMENTS` mentions `vencord` or a change touches Vencord APIs, also run the checkout
verification from `docs/testing.md` (`pnpm sync`, then inside `.vencord/`: `pnpm test:ts`,
`pnpm lint`, `pnpm buildStandalone --dev`).

Report format:

- One line per command: `PASS` or `FAIL (exit N)`.
- For failures: the first actionable error block, maximum 20 lines.
- If everything passes, state the exact commands and exit codes that prove it.

Do not fix anything in this command. Do not paste full logs, coverage tables or warnings.
