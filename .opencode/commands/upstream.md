---
description: Check the pinned Vencord snapshot for upstream drift
agent: explore
subagent: true
---

Compare `vencord.lock.json` with `Vendicated/Vencord@main` for the files listed in the lock.

Steps:

1. Read `vencord.lock.json`.
2. For each file, fetch the current blob SHA from the GitHub API (contents endpoint with
   `ref=main`) and compare.
3. Report only files whose SHA changed or that no longer exist.

Output, maximum 15 lines:

```
DRIFT: n files
<file>  <old sha> -> <new sha>
```

Then list, in one line per file, which API or hook a maintainer must re-check (settings,
context menu, message accessory, chat bar button, before-send, native helper).

Do not read the whole upstream plugin and do not propose patches.
