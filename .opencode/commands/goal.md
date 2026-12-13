---
description: Define a goal with acceptance tests before touching code
agent: plan
---

Goal: $ARGUMENTS

Produce a goal contract, no code and no file edits. Keep it under 60 lines:

1. **Objective** — one paragraph, observable outcome.
2. **Scope** — modules and files expected to change; what is explicitly out of scope.
3. **Acceptance tests** — the exact test names or commands that must fail before and pass after.
4. **Contracts** — public types, settings keys, or prompts affected.
5. **Risks** — security, token cost, upstream drift, user-visible behavior.
6. **Verification** — local commands and whether a Vencord checkout is required.

Check `docs/architecture.md` and the relevant skill for the project rules. If the request
conflicts with the non-negotiable rules in `AGENTS.md`, say so instead of planning around it.
Finish by stating whether the goal needs a worktree and which branch name it should use.
