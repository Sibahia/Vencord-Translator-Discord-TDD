#!/usr/bin/env node
/*
 * Runs the local verification matrix and reports only failures.
 * Exits non-zero if any step fails.
 */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

const steps = [
    { name: "test", args: ["run", "test"] },
    { name: "typecheck", args: ["run", "typecheck"] },
    { name: "lint", args: ["run", "lint:repo"] },
    { name: "upstream", args: ["run", "upstream"] }
];

const results = [];

for (const step of steps) {
    process.stdout.write(`\n=== ${step.name} ===\n`);
    // Static arguments only: a single command string keeps Windows .cmd shims working
    // without Node's shell+args deprecation warning.
    const result = spawnSync([pnpm, ...step.args].join(" "), {
        cwd: root,
        stdio: "inherit",
        shell: true
    });
    const code = result.error ? 1 : result.status ?? 1;
    results.push({ name: step.name, code });
    if (result.error) console.error(result.error.message);
}

console.log("\n=== verify ===");
for (const result of results) {
    console.log(`${result.code === 0 ? "PASS" : "FAIL"}  ${result.name}`);
}

if (results.some(result => result.code !== 0)) {
    process.exit(1);
}
