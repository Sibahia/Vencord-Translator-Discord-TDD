# AGENTS.md — SmartTranslate

Single-message Discord translator built as a Vencord userplugin. Translation goes through an
OpenAI-compatible chat completion endpoint (Groq / Gemini / custom); only the target message
is sent, never prior channel messages as context. Placeholders protect Discord syntax,
line breaks and Markdown, and the translated text is rendered with Discord's parser.

This repository is the canonical source. A pinned Vencord checkout is created by
`scripts/sync-to-vencord.mjs`; the plugin is copied to `src/userplugins/smartTranslate`.

## Verify

Local (this repo): `pnpm test`, `pnpm typecheck`, `pnpm lint:repo`, `pnpm verify`.

Vencord checkout (scripted): `pnpm sync` then, inside `.vencord/`:
`pnpm test:ts` (tsc --noEmit), `pnpm lint` (oxlint), `pnpm buildStandalone --dev`.

Never claim a command passed without running it in this session. `pnpm build` is not
verifiable from the repository root.

## Non-negotiable

1. No new dependencies in Vencord's `package.json`. No local inference (Ollama/ONNX/Transformers.js).
2. `definePlugin.name = "SmartTranslate"`; never modify or shadow the upstream `Translate` plugin.
3. Use Vencord internal aliases only: `@api/Settings`, `@utils/types`, `@webpack/common`, `@components/*`.
4. Keep all five entry points working: `messagePopoverButton`, `contextMenus["message"]`,
   `renderMessageAccessory`, `chatBarButton`, `onBeforeMessageSend`.
5. `core/` and `providers/` must not import `@webpack/common`, React, the DOM or Vencord aliases.
   Dependencies are injected; Discord `Message` objects satisfy the structural types.
6. Preserve GPL-3.0 headers on files derived from Vencord.
7. Never commit API keys. Never log message content, prompts, or `Authorization` headers.
8. Every behavior change ships with a test that fails without it.
9. Changing a contract means updating its doc and its skill in the same PR.
10. If these instructions and the Vencord source disagree, the source wins; record the drift in
    `docs/upstream.md`.

## Map

- `docs/checklist.md` — progress against the defined scope, with weights and debt.
- `docs/architecture.md` — module boundaries and contracts.
- `docs/pipeline.md` — current rendering/translation flow map and pending backlog.
- `docs/testing.md` — test pyramid, fixtures, mocks, thresholds.
- `docs/security.md` — threat model, secrets, endpoint rules.
- `docs/workflow.md` — goals, worktrees, agents, skills, releases.
- `docs/upstream.md` — verified upstream snapshot and drift procedure.
- `.opencode/skills/*` — operational detail, loaded on demand.

## Context budget

`grep` before `read`; never read `languages.ts` or whole upstream plugin files.
Use the `explore` subagent for upstream drift; never paste upstream files into prompts.
One goal per session: `/goal` → `/worktree` → PR. Compact at phase boundaries.

## Flow

`/goal` defines scope and acceptance tests (plan agent, no code). `/worktree` creates
`feat/<slug>` and an isolated worktree. Smallest diff, then `/verify`, conventional commits,
PR with green checks and squash merge. Release by tag after merge; tags are immutable.

## Done

Tests added and green; local verification green; typecheck/lint/build green on the pinned
Vencord SHA; no secrets; no console noise; docs and skills updated.
