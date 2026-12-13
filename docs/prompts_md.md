# Deprecated — moved

The runtime prompt and the development templates now live in
[`docs/prompts.md`](prompts.md).

The old bootstrap prompt told the agent to attach every upstream file, which cost roughly
40k tokens per session and encouraged copying stale code. Use the template in
`docs/prompts.md` instead: read `AGENTS.md`, name only the upstream files you need, and quote
signatures rather than whole files.
