---
description: Review the current diff with the reviewer subagent
agent: reviewer
subagent: true
---

Review the current branch against the default branch.

Inputs:

- `git diff --stat $(git merge-base HEAD origin/main)...HEAD` (or `main` if no remote).
- The goal file in `docs/goals/` if one exists.

Follow your reviewer contract: findings ordered by severity, `file:line`, one line each, and
the fix in the same line. Do not edit files. Do not review untouched code.

If there is no diff, say so and stop.
