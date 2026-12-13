---
description: Prepare a release tag, changelog entry and artifact
agent: build
---

Target version: $ARGUMENTS

Preconditions, verify each and stop on the first failure:

1. Working tree clean and `main` up to date.
2. `pnpm verify` passes.
3. `CHANGELOG.md` has an entry for this version, or create one from merged commits since the
   last tag (conventional commits only).
4. `package.json` version matches.

Then:

1. Bump `package.json`, update `CHANGELOG.md`.
2. Commit `chore(release): v<version>`.
3. Create an annotated tag `v<version>`.
4. Print the exact `git push` commands for the commit and the tag. Do not push.

Tags are immutable. If the tag already exists, stop and report it.
