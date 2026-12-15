---
name: Repo operations
description: Worktrees, branches, PRs, CI checks, releases, rulesets and skill audits
---

# Repo operations

## Branches and worktrees

- `feat/<slug>`, `fix/<slug>`, `test/<slug>`, `docs/<slug>`.
- One goal per worktree; at most two active.
- Use the native `worktree_create` tool, then move the session to the new directory.
- After a squash merge, `git worktree remove --force` still leaves ignored files (`node_modules`,
  `.vencord`); delete the directory explicitly, then `git branch -D` the merged branch.
- `gh pr merge --delete-branch` cannot delete a local branch that another worktree holds, and it
  errors when `main` is checked out elsewhere. Merge, then delete branches manually.

## Commits

Conventional commits, imperative, scoped: `feat(core): ...`, `fix(providers): ...`,
`test(sanitizer): ...`, `docs(security): ...`, `chore(release): vX.Y.Z`.

## Pull request

- Small and focused; one goal.
- Required checks (job names): `test`, `typecheck`, `lint`, `gitleaks`, and `build` once the
  plugin port lands.
- Squash merge only; linear history; no force push to `main`.

## Release

1. `pnpm verify` green.
2. Update `CHANGELOG.md` and `package.json` version.
3. Annotated tag `vX.Y.Z`; push commit and tag.
4. CI runs `node scripts/package-release.mjs` and publishes `smartTranslate.zip`,
   `vencord-dist.zip`, `SmartTranslate-Setup.zip` (Windows installer) and `SHA256SUMS`, with
   provenance attestations. The offline installer variant (CLI bundled in the zip) is future work.
5. Tags are immutable: `.github/rulesets/tags.json` blocks deletion and updates of `v*`.

## Branch protection

Two rulesets are versioned: `main.json` (solo maintainer, 0 approvals, checks and PR flow still
apply) and `main.strict.json` (1 approval, CODEOWNERS, last-push approval). Apply with:

```bash
gh api --method POST repos/<owner>/<repo>/rulesets --input .github/rulesets/main.json
```

Never add a bypass actor. With 1 approval + last-push approval the author cannot self-approve,
so switch to `main.strict.json` only when a second reviewer exists.

## Skills

- Third-party skills are global (`~/.agents/skills`), never vendored.
- `DO_NOT_TRACK=1` when running `npx skills`; keep the audit enabled.
- Audit with `skills-auditor` before adoption; re-audit after every update.
- Reject skills that mutate repos autonomously or send data to a third party.
- Never pass `--bypass-audit`.

## Secrets

- `.env*` gitignored; `gitleaks` in CI.
- API keys live only in Vencord settings (plain text) and in protected GitHub environments for
  evals.
- Never paste keys into issues, PRs or logs.
