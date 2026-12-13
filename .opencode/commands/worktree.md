---
description: Create an isolated worktree and branch for a goal
agent: build
---

Goal slug: $ARGUMENTS

Use the native worktree tool (`worktree_create`) with the name of the slug. Do not run
`git worktree` manually unless the native tool is unavailable.

Then:

1. Switch the session working directory to the new worktree.
2. Create `docs/goals/<slug>.md` with the goal contract from `/goal` (objective, acceptance
   tests, scope, verification). Keep it under 40 lines.
3. Print the branch name, worktree path and the first command to run (`pnpm test`).

Rules:

- Branch prefix: `feat/`, `fix/`, `test/` or `docs/` followed by the slug.
- One goal per worktree; never reuse a worktree for a second goal.
- Do not commit or push in this command.
