#!/usr/bin/env node
/*
 * Copies this repository's plugin into a pinned Vencord checkout.
 *
 *   node scripts/sync-to-vencord.mjs           # clone/checkout + copy
 *   node scripts/sync-to-vencord.mjs --install # also install Vencord deps
 *   node scripts/sync-to-vencord.mjs --help
 */

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const lock = JSON.parse(readFileSync(join(root, "vencord.lock.json"), "utf8"));
const checkout = join(root, ".vencord");
const pluginSource = join(root, "plugin", "src", "smartTranslate");
const pluginTarget = join(checkout, "src", "userplugins", "smartTranslate");
const install = process.argv.includes("--install");

if (process.argv.includes("--help")) {
    console.log("Usage: node scripts/sync-to-vencord.mjs [--install]");
    process.exit(0);
}

const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

function run(command, args, cwd) {
    const needsShell = process.platform === "win32" && command.endsWith(".cmd");
    const result = needsShell
        ? spawnSync([command, ...args].join(" "), { cwd, stdio: "inherit", shell: true })
        : spawnSync(command, args, { cwd, stdio: "inherit" });
    if (result.error) throw result.error;
    if (result.status !== 0) {
        throw new Error(`${command} ${args.join(" ")} exited with ${result.status}`);
    }
}

if (!existsSync(join(checkout, ".git"))) {
    console.log(`Cloning ${lock.repository} into .vencord/`);
    rmSync(checkout, { recursive: true, force: true });
    run("git", ["clone", "--filter=blob:none", `https://github.com/${lock.repository}.git`, checkout], root);
}

console.log(`Checking out pinned commit ${lock.commit}`);
run("git", ["fetch", "--depth=1", "origin", lock.commit], checkout);
run("git", ["checkout", "--force", lock.commit], checkout);

if (install) {
    console.log("Installing Vencord dependencies (this takes a while)");
    run(pnpm, ["install", "--frozen-lockfile"], checkout);
}

if (!existsSync(pluginSource)) {
    console.error(`Missing ${pluginSource}. Nothing to copy.`);
    process.exit(1);
}

rmSync(pluginTarget, { recursive: true, force: true });
cpSync(pluginSource, pluginTarget, { recursive: true });

console.log(`
Synced ${pluginSource}
    -> ${pluginTarget}

Next:
  cd .vencord
  ${pnpm} test:ts
  ${pnpm} lint
  ${pnpm} buildStandalone --dev
`);
