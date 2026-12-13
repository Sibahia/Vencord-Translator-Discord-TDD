## Goal

<!-- One goal per PR. Link the goal file in docs/goals/ when one exists. -->

## What changed

<!-- Smallest diff that satisfies the goal. -->

## Verification

- [ ] `pnpm verify` (tests, typecheck, lint, upstream check)
- [ ] Vencord checkout verification when a Vencord API changed

## Checklist

- [ ] A test fails without this change
- [ ] `core/` and `providers/` remain free of React, DOM and Vencord imports
- [ ] No API keys, message content or prompts in logs or errors
- [ ] Docs and skills updated when a contract changed
- [ ] No new dependency added to Vencord's `package.json`

## Notes for the reviewer

<!-- Risks, trade-offs, follow-ups. Keep it short. -->
