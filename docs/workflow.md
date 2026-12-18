# Workflow

## Agents

All custom subagents **inherit the session model** by default. This keeps them usable when a
provider is blocked in your country. Override a model only after verifying it works:

```bash
opencode run --model <provider/model> "reply with ok" --archived
```

| Agent | Mode | Model | Permissions | Output contract |
| --- | --- | --- | --- | --- |
| `build` | primary | session | edit plugin/tests/docs, shell allowlist, push asks | diff + tests |
| `plan` | primary | session | no edits, read-only | plan ≤ 60 lines |
| `explore` | subagent | inherit | read/grep/glob; no shell, no network | ≤ 15 bullets with `path:line` |
| `reviewer` | subagent | inherit | read/grep/glob; edit and shell denied | ≤ 40 lines, severity + `file:line` |
| `test-author` | subagent | inherit | edit only `tests/**`, shell `pnpm test*` | files + test names + failure summary |
| `security` | subagent | inherit | read/grep/glob; edit and shell denied | asset/threat/mitigation table |
| `docs` | subagent | inherit | edit only `docs/**`, `README*.md` | files touched + 3-line summary |
| `skills-auditor` | subagent | inherit | read/grep; shell asks | `safe` / `review` / `reject` + findings |

Rules:

- `build` may launch the six subagents; `general` is denied (broad and expensive).
- Subagents cannot launch subagents.
- One goal = one worktree = one branch = one PR. At most two active worktrees.
- Do not launch a subagent for fewer than three changed files.
- Review only the diff (`git diff main...HEAD`), never the whole repository.
- Each brief is self-contained: exact files, acceptance criteria, verification command,
  output format.

## Model policy

- Default: inherit. This guarantees availability.
- Optional tiers, only if the provider is reachable from your network:
  cheap (`google/gemini-3.5-flash-lite`, `deepseek/deepseek-flash`), strong
  (`google/gemini-4-neon`, `deepseek/deepseek-v4-pro`).
- Never put a hard-coded model in an agent file without probing it first; a blocked model
  makes the subagent unusable.
- Free models from the `opencode` provider worked for this repository during development.

To change one agent:

```jsonc
// opencode.jsonc — only after the probe succeeds
"agents": { "reviewer": { "model": "deepseek/deepseek-v4-pro#high" } }
```

## Goals and worktrees

```text
/goal <slug>       scope, acceptance tests, affected modules, risks
/worktree <slug>   creates feat/<slug> + worktree, writes docs/goals/<slug>.md
/verify            runs the matrix, reports failures only
/upstream          compares the pinned snapshot with Vencord main
/review            launches the reviewer subagent on the diff
/release <semver>  changelog, tag, artifact, attestation
```

## Skills

Project skills (`.opencode/skills/`, versioned, no scripts, no network):

| Skill | Purpose |
| --- | --- |
| `vencord-api` | plugin hooks, settings, aliases, native IPC, known traps |
| `smarttranslate-core` | sanitizer, prompt, message content, cache and error contracts |
| `test-harness` | Vitest setup, mocks, fixtures, thresholds |
| `repo-ops` | worktrees, branches, PR, rulesets, releases, secrets |
| `translation-quality` | prompt rubric, adversarial fixtures, eval budget |
| `context7-cli` | current library docs via `npx ctx7`, no MCP server |

Third-party skills are installed globally, never vendored:

```bash
# Telemetry off for the CLI itself; keep its security audit enabled.
export DO_NOT_TRACK=1

npx skills add getsentry/skills --skill agents-md --skill prompt-optimizer \
  --skill code-review --skill gha-security-review -a opencode -g -y
npx skills add antfu/skills --skill vitest -a opencode -g -y
npx skills add obra/superpowers --skill verification-before-completion \
  --skill test-driven-development -a opencode -g -y
npx skills add openai/skills --skill security-threat-model -a opencode -g -y

npx skills list
```

`context7-mcp` (already present globally) needs the Context7 MCP server, which this project
does not configure. Use the project `context7-cli` skill with `npx ctx7@latest` instead.

Skill safety policy:

1. Run `skills-auditor` (`skill-scanner`) plus a manual read of `scripts/` before adopting a
   skill that ships code.
2. Reject skills that push, label, close PRs or create commits autonomously.
3. Reject skills that phone home. Superpowers' visual companion is telemetry; do not install
   the plugin, only individual skills.
4. Never pass `--bypass-audit`.
5. No third-party skill is copied into this GPL repository; check each license first.
6. Re-audit after `npx skills update`.
7. A new skill stays unusable until its exact ID is added to the `skill` allowlist in
   `opencode.jsonc` (the global default is `deny`). Add the ID and the audit verdict in the
   same PR.

## Branch protection

`main` requires a pull request, resolved conversations, linear history, no force push and no
deletion. Required checks are the workflow job names: `test`, `typecheck`, `lint`, `gitleaks`
(plus `build` once the plugin port lands). Admins are not exempt.

Two rulesets are versioned:

| File | Approvals | Use when |
| --- | --- | --- |
| `.github/rulesets/main.json` | 0 | Solo maintainer. Checks and PR flow still apply. |
| `.github/rulesets/main.strict.json` | 1 + CODEOWNERS + last-push approval | A second maintainer or bot reviewer exists. |

Apply one of them:

```bash
gh api --method POST repos/<owner>/<repo>/rulesets --input .github/rulesets/main.json
```

Tags are protected separately by `.github/rulesets/tags.json` (`refs/tags/v*`: no deletion, no
update). Apply it once per repository:

```bash
gh api --method POST repos/<owner>/<repo>/rulesets --input .github/rulesets/tags.json
```

With no bypass actors, a published release tag cannot be moved or deleted by anyone, including
the owner. Fix a bad release with a new tag, never by rewriting the old one.

With one required approval and `require_last_push_approval`, the author cannot approve their
own PR. Start with `main.json`; switch to `main.strict.json` only after the second reviewer is
available. Never add a bypass actor.

## Release

1. Merge the PR (squash).
2. `/release X.Y.Z` updates `CHANGELOG.md`, bumps `package.json`, creates the tag.
3. CI runs `node scripts/package-release.mjs` (also `pnpm package:release`), which builds
   `smartTranslate.zip`, `vencord-dist.zip` and `SmartTranslate-Setup.zip` with deterministic
   maximum-deflate ZIPs, then writes `SHA256SUMS` and attests provenance for all four assets.
4. Tags are immutable; never move or delete one.

`SmartTranslate-Setup.zip` is Windows-only today: `Install.cmd` + `install.ps1` download the
official Vencord Installer CLI at install time and verify its pinned SHA-256. An offline variant
that bundles the CLI inside the zip is documented future work, not shipped yet.
