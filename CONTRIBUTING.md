# Contributing

## Setup

```bash
corepack enable
pnpm install
pnpm verify
```

Node.js 22 or newer is required. Do not add dependencies to Vencord's `package.json`; the
plugin must build with Vencord's existing dependency tree.

## Workflow

1. Define the goal: scope, acceptance tests, affected modules (`/goal`).
2. Work in an isolated worktree and branch: `feat/<slug>`, `fix/<slug>`, `test/<slug>`,
   `docs/<slug>`.
3. Write the failing test first, then the smallest implementation.
4. Run `pnpm verify`. For changes that touch Vencord APIs, also run the checkout
   verification described in `docs/testing.md`.
5. Open a PR using the template. Keep it small and focused; squash merge only.

## Commits

Conventional commits, imperative subject, scoped when useful:

```
feat(core): keep placeholder tokens stable across edits
fix(providers): map 429 with Retry-After to a rate-limit error
test(sanitizer): cover placeholder collision in user messages
docs(security): document endpoint trust boundary
```

## Code rules

- `core/` and `providers/` are pure TypeScript: no React, no DOM, no Vencord aliases.
  Inject `fetch`, clocks and message sources.
- Discord objects satisfy structural interfaces; do not import `@vencord/discord-types`
  into `core/`.
- Keep GPL-3.0 headers on files derived from Vencord.
- No `any` without a comment explaining why a narrower type is impossible.
- UI code stays thin; logic belongs in `core/`.

## Tests

- Unit tests for pure logic, integration tests with a mocked `fetch`.
- Deterministic: no real timers, no network, no randomness without a seed.
- Fixtures live in `tests/fixtures/` and must include slang, profanity, code blocks,
  mentions, emojis, URLs, RTL text and prompt-injection attempts.
- Coverage thresholds apply to `core/` and `providers/`.

## Skills and agents

Third-party skills are installed globally and are never vendored into this repository.
Before installing one, run the audit described in `docs/workflow.md`. Project skills live in
`.opencode/skills/` and must not contain scripts or network calls.

## License

By contributing you agree that your contribution is licensed under GPL-3.0-or-later.
