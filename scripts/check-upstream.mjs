#!/usr/bin/env node
/*
 * Compares vencord.lock.json with Vendicated/Vencord@main.
 *
 * Default: report drift, exit 0 (a moved upstream must not block offline work).
 *   node scripts/check-upstream.mjs --strict
 * exits 1 when any pinned file changed or disappeared.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const lock = JSON.parse(readFileSync(join(root, "vencord.lock.json"), "utf8"));
const strict = process.argv.includes("--strict");
const api = "https://api.github.com";

const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "smarttranslate-upstream-check"
};
if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
}

async function get(path) {
    const response = await fetch(`${api}${path}`, { headers });
    if (!response.ok) throw new Error(`${response.status} for ${path}`);
    return response.json();
}

async function main() {
    const head = await get(`/repos/${lock.repository}/commits/main`);
    const changed = [];

    for (const [file, sha] of Object.entries(lock.files)) {
        const remote = await get(
            `/repos/${lock.repository}/contents/${lock.pluginPath}/${file}?ref=main`
        );
        if (remote.sha !== sha) changed.push({ file, sha, remote: remote.sha });
    }

    const behind = head.sha !== lock.commit;
    console.log(`pinned commit : ${lock.commit}`);
    console.log(`upstream main : ${head.sha}${behind ? "  (moved)" : "  (same)"}`);
    console.log(`plugin files  : ${Object.keys(lock.files).length}`);

    if (changed.length === 0 && !behind) {
        console.log("\nNo drift. The pinned snapshot still matches upstream.");
        return;
    }

    if (changed.length === 0) {
        console.log("\nNo plugin file changed, but main moved. Bump the pin when convenient.");
        return;
    }

    console.log(`\nDrift in ${changed.length} file(s):`);
    for (const entry of changed) {
        console.log(`  ${entry.file}  ${entry.sha} -> ${entry.remote}`);
    }
    console.log("\nRe-check the affected hooks, then update vencord.lock.json (docs/upstream.md).");

    if (strict) process.exitCode = 1;
}

main().catch(error => {
    console.warn(`Upstream check skipped: ${error.message}`);
    if (strict) process.exitCode = 1;
});
