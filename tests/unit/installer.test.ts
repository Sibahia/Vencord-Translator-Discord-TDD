/*
 * Windows installer behavior, exercised through the real PowerShell script with fake
 * payloads and fake installer CLIs. No network and no Discord needed.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const repoRoot = join(import.meta.dirname, "..", "..");
const installerScript = join(repoRoot, "scripts", "install", "install.ps1");

interface RunResult {
    status: number | null;
    stdout: string;
    stderr: string;
}

const tempDirs: string[] = [];

function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "smarttranslate-installer-"));
    tempDirs.push(dir);
    return dir;
}

function write(path: string, content: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
}

function makePayload(includePatcher = true): string {
    const dir = makeTempDir();
    if (includePatcher) write(join(dir, "dist", "patcher.js"), "new patcher");
    write(join(dir, "dist", "renderer.js"), "new renderer");
    write(join(dir, "dist", "preload.js"), "new preload");
    write(join(dir, "VERSION"), "9.9.9\n");
    return dir;
}

function makeFakeCli(): string {
    const dir = makeTempDir();
    if (process.platform === "win32") {
        const path = join(dir, "fake-cli.cmd");
        writeFileSync(path, [
            "@echo off",
            ">>\"%FAKE_LOG%\" echo ARGS=%*",
            ">>\"%FAKE_LOG%\" echo USER_DATA=%VENCORD_USER_DATA_DIR%",
            ">>\"%FAKE_LOG%\" echo DEV_INSTALL=%VENCORD_DEV_INSTALL%",
            "exit /b %FAKE_EXIT%"
        ].join("\r\n"));
        return path;
    }

    const path = join(dir, "fake-cli.sh");
    writeFileSync(path, [
        "#!/bin/sh",
        "{",
        "  printf 'ARGS=%s\\n' \"$*\"",
        "  printf 'USER_DATA=%s\\n' \"${VENCORD_USER_DATA_DIR:-}\"",
        "  printf 'DEV_INSTALL=%s\\n' \"${VENCORD_DEV_INSTALL:-}\"",
        "} >> \"$FAKE_LOG\"",
        "exit \"${FAKE_EXIT:-0}\""
    ].join("\n"));
    chmodSync(path, 0o755);
    return path;
}

interface CliCall {
    args: string[];
    userData: string;
    devInstall: string;
}

function readCliCall(log: string): CliCall {
    const values = new Map<string, string>();
    for (const line of readFileSync(log, "utf8").trimEnd().split(/\r?\n/)) {
        const separator = line.indexOf("=");
        values.set(line.slice(0, separator), line.slice(separator + 1));
    }
    return {
        args: (values.get("ARGS") ?? "").split(" ").filter(Boolean),
        userData: values.get("USER_DATA") ?? "",
        devInstall: values.get("DEV_INSTALL") ?? ""
    };
}

function runPowerShell(exe: string, args: string[], env: Record<string, string> = {}): Promise<RunResult> {
    return new Promise((resolvePromise, reject) => {
        const child = spawn(exe, ["-NoProfile", "-NonInteractive", ...args], {
            env: {
                ...process.env,
                SMARTTRANSLATE_SKIP_DISCORD: "1",
                ...env
            }
        });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
        child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
        child.on("error", reject);
        child.on("close", status => resolvePromise({ status, stdout, stderr }));
    });
}

function runPwsh(args: string[], env: Record<string, string> = {}): Promise<RunResult> {
    return runPowerShell("pwsh", args, env);
}

function runInstaller(args: string[], env: Record<string, string> = {}): Promise<RunResult> {
    return runPwsh(["-File", installerScript, ...args], env);
}

function makeSetupDir(includePatcher = true): string {
    const dir = makePayload(includePatcher);
    writeFileSync(join(dir, "install.ps1"), readFileSync(installerScript));
    return dir;
}

function quotePs(value: string): string {
    return `'${value.replaceAll("'", "''")}'`;
}

afterEach(() => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop();
        if (dir) rmSync(dir, { recursive: true, force: true });
    }
});

describe("windows installer", () => {
    it("installs the payload into the target directory and runs the CLI as a dev install", async () => {
        const payload = makePayload();
        const target = join(makeTempDir(), "SmartTranslate");
        const fakeCli = makeFakeCli();
        const log = join(makeTempDir(), "cli.log");

        const result = await runInstaller([
            "-PayloadDir", payload,
            "-TargetDir", target,
            "-InstallerPath", fakeCli,
            "-Force"
        ], { FAKE_LOG: log, FAKE_EXIT: "0" });

        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
        expect(readFileSync(join(target, "dist", "patcher.js"), "utf8")).toBe("new patcher");
        expect(readFileSync(join(target, "dist", "package.json"), "utf8").trim()).toBe("{}");

        const installInfo = JSON.parse(readFileSync(join(target, "install.json"), "utf8")) as {
            version: string;
            targetDir: string;
        };
        expect(installInfo.version).toBe("9.9.9");
        expect(resolve(installInfo.targetDir)).toBe(resolve(target));

        const call = readCliCall(log);
        expect(call.args).toEqual(["--install", "--branch", "auto"]);
        expect(resolve(call.userData)).toBe(resolve(target));
        expect(call.devInstall).toBe("1");
        expect(result.stdout).toContain("Test connection");
    }, 20_000);

    it("passes an explicit branch to the CLI instead of prompting", async () => {
        const payload = makePayload();
        const target = join(makeTempDir(), "SmartTranslate");
        const fakeCli = makeFakeCli();
        const log = join(makeTempDir(), "cli.log");

        const result = await runInstaller([
            "-PayloadDir", payload,
            "-TargetDir", target,
            "-InstallerPath", fakeCli,
            "-Branch", "ptb",
            "-Force"
        ], { FAKE_LOG: log, FAKE_EXIT: "0" });

        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
        expect(readCliCall(log).args).toEqual(["--install", "--branch", "ptb"]);
    }, 20_000);

    it("rejects an invalid branch without touching the target or calling the CLI", async () => {
        const payload = makePayload();
        const target = join(makeTempDir(), "SmartTranslate");
        const fakeCli = makeFakeCli();
        const log = join(makeTempDir(), "cli.log");

        const result = await runInstaller([
            "-PayloadDir", payload,
            "-TargetDir", target,
            "-InstallerPath", fakeCli,
            "-Branch", "nightly",
            "-Force"
        ], { FAKE_LOG: log, FAKE_EXIT: "0" });

        expect(result.status).not.toBe(0);
        expect(`${result.stdout}\n${result.stderr}`).toContain("nightly");
        expect(existsSync(log)).toBe(false);
        expect(existsSync(target)).toBe(false);
    }, 20_000);

    it("refuses an incomplete payload without creating the target or calling the CLI", async () => {
        const payload = makePayload(false);
        const target = join(makeTempDir(), "SmartTranslate");
        const fakeCli = makeFakeCli();
        const log = join(makeTempDir(), "cli.log");

        const result = await runInstaller([
            "-PayloadDir", payload,
            "-TargetDir", target,
            "-InstallerPath", fakeCli,
            "-Force"
        ], { FAKE_LOG: log, FAKE_EXIT: "0" });

        expect(result.status).not.toBe(0);
        expect(`${result.stdout}\n${result.stderr}`).toContain("patcher.js");
        expect(existsSync(log)).toBe(false);
        expect(existsSync(target)).toBe(false);
    }, 20_000);

    it("restores the previous dist when the Vencord installer fails", async () => {
        const payload = makePayload();
        const target = join(makeTempDir(), "SmartTranslate");
        write(join(target, "dist", "patcher.js"), "old patcher");
        const fakeCli = makeFakeCli();
        const log = join(makeTempDir(), "cli.log");

        const result = await runInstaller([
            "-PayloadDir", payload,
            "-TargetDir", target,
            "-InstallerPath", fakeCli,
            "-Force"
        ], { FAKE_LOG: log, FAKE_EXIT: "7" });

        expect(result.status).not.toBe(0);
        expect(readFileSync(join(target, "dist", "patcher.js"), "utf8")).toBe("old patcher");
        expect(existsSync(join(target, "install.json"))).toBe(false);
        expect(readdirSync(target)).toEqual(["dist"]);
        expect(`${result.stdout}\n${result.stderr}`).toContain("7");
    }, 20_000);

    it("uninstalls by running the CLI and removing the target directory", async () => {
        const target = join(makeTempDir(), "SmartTranslate");
        write(join(target, "dist", "patcher.js"), "patcher");
        write(join(target, "install.json"), "{}\n");
        const fakeCli = makeFakeCli();
        const log = join(makeTempDir(), "cli.log");

        const result = await runInstaller([
            "-Uninstall",
            "-TargetDir", target,
            "-InstallerPath", fakeCli,
            "-Force"
        ], { FAKE_LOG: log, FAKE_EXIT: "0" });

        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
        expect(existsSync(target)).toBe(false);
        const call = readCliCall(log);
        expect(call.args).toEqual(["--uninstall", "--branch", "auto"]);
        expect(resolve(call.userData)).toBe(resolve(target));
        expect(call.devInstall).toBe("1");
    }, 20_000);

    it("does not touch the filesystem or download the CLI on -DryRun", async () => {
        const payload = makePayload();
        const target = join(makeTempDir(), "SmartTranslate");

        const result = await runInstaller([
            "-DryRun",
            "-PayloadDir", payload,
            "-TargetDir", target,
            "-Force"
        ]);

        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
        expect(existsSync(target)).toBe(false);
        expect(result.stdout).toContain(target);
        expect(result.stdout.toLowerCase()).toContain("dry run");
        expect(result.stdout).toContain("--branch auto");
    }, 20_000);

    it("resolves the default payload next to install.ps1", async () => {
        const setup = makeSetupDir();
        const target = join(makeTempDir(), "SmartTranslate");

        const result = await runPwsh([
            "-File", join(setup, "install.ps1"),
            "-DryRun",
            "-TargetDir", target,
            "-Force"
        ]);

        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
        expect(result.stdout).toContain(join(setup, "dist"));
        expect(result.stdout.toLowerCase()).toContain("dry run");
    }, 20_000);

    it.skipIf(process.platform !== "win32")("resolves the default payload under Windows PowerShell 5.1", async () => {
        const setup = makeSetupDir();
        const target = join(makeTempDir(), "SmartTranslate");

        const result = await runPowerShell("powershell.exe", [
            "-ExecutionPolicy", "Bypass",
            "-File", join(setup, "install.ps1"),
            "-DryRun",
            "-TargetDir", target,
            "-Force"
        ]);

        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
        expect(result.stdout).toContain(join(setup, "dist"));
        expect(result.stdout.toLowerCase()).toContain("dry run");
    }, 30_000);

    it("downloads the CLI helper and rejects a checksum mismatch", async () => {
        const body = Buffer.from("fake vencord installer cli");
        const server = createServer((_, response) => {
            response.writeHead(200, { "Content-Type": "application/octet-stream" });
            response.end(body);
        });
        await new Promise<void>(resolvePromise => server.listen(0, "127.0.0.1", resolvePromise));
        const port = (server.address() as AddressInfo).port;
        const url = `http://127.0.0.1:${port}/cli`;

        try {
            const dir = makeTempDir();
            const destination = join(dir, "fake-cli.bin");
            const goodHash = createHash("sha256").update(body).digest("hex");

            const ok = await runPwsh(["-Command", [
                `. ${quotePs(installerScript)}`,
                `Get-VencordInstallerCli -Destination ${quotePs(destination)} -Url ${quotePs(url)} -ExpectedSha256 '${goodHash}' | Out-Null`,
                "Write-Output 'DOWNLOAD_OK'"
            ].join("; ")]);

            expect(ok.status, `${ok.stdout}\n${ok.stderr}`).toBe(0);
            expect(ok.stdout).toContain("DOWNLOAD_OK");
            expect(readFileSync(destination).equals(body)).toBe(true);

            const mismatchDestination = join(dir, "mismatch.bin");
            const bad = await runPwsh(["-Command", [
                `. ${quotePs(installerScript)}`,
                `try { Get-VencordInstallerCli -Destination ${quotePs(mismatchDestination)} -Url ${quotePs(url)} -ExpectedSha256 '${"0".repeat(64)}' | Out-Null; Write-Output 'UNEXPECTED_SUCCESS' } catch { Write-Output ('ERR=' + $_.Exception.Message) }`
            ].join("; ")]);

            expect(bad.status, `${bad.stdout}\n${bad.stderr}`).toBe(0);
            expect(bad.stdout).toContain("SHA-256");
            expect(existsSync(mismatchDestination)).toBe(false);
        } finally {
            await new Promise<void>(resolvePromise => server.close(() => resolvePromise()));
        }
    }, 20_000);

    it("computes a lowercase SHA-256 hex digest without cmdlets", async () => {
        const setup = makeSetupDir();
        const file = join(setup, "dist", "patcher.js");
        const expected = createHash("sha256").update(readFileSync(file)).digest("hex");

        const result = await runPwsh(["-Command", [
            `function global:Get-FileHash { throw [System.Management.Automation.CommandNotFoundException]::new('Get-FileHash') }`,
            `. ${quotePs(installerScript)}`,
            `Write-Output ('HASH=' + (Get-Sha256Hex -Path ${quotePs(file)}))`
        ].join("; ")]);

        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
        expect(result.stdout).toContain(`HASH=${expected}`);
    }, 20_000);

    it.skipIf(process.platform !== "win32")("verifies the download without the Get-FileHash cmdlet under Windows PowerShell 5.1", async () => {
        const body = Buffer.from("fake vencord installer cli");
        const server = createServer((_, response) => {
            response.writeHead(200, { "Content-Type": "application/octet-stream" });
            response.end(body);
        });
        await new Promise<void>(resolvePromise => server.listen(0, "127.0.0.1", resolvePromise));
        const port = (server.address() as AddressInfo).port;
        const url = `http://127.0.0.1:${port}/cli`;

        try {
            const dir = makeTempDir();
            const destination = join(dir, "fake-cli.bin");
            const goodHash = createHash("sha256").update(body).digest("hex");
            const shadow = "function global:Get-FileHash { throw [System.Management.Automation.CommandNotFoundException]::new('Get-FileHash') }";

            const ok = await runPowerShell("powershell.exe", ["-ExecutionPolicy", "Bypass", "-Command", [
                shadow,
                `. ${quotePs(installerScript)}`,
                `Get-VencordInstallerCli -Destination ${quotePs(destination)} -Url ${quotePs(url)} -ExpectedSha256 '${goodHash}' | Out-Null`,
                "Write-Output 'DOWNLOAD_OK'"
            ].join("; ")]);

            expect(ok.status, `${ok.stdout}\n${ok.stderr}`).toBe(0);
            expect(ok.stdout).toContain("DOWNLOAD_OK");
            expect(readFileSync(destination).equals(body)).toBe(true);

            const mismatchDestination = join(dir, "mismatch.bin");
            const bad = await runPowerShell("powershell.exe", ["-ExecutionPolicy", "Bypass", "-Command", [
                shadow,
                `. ${quotePs(installerScript)}`,
                `try { Get-VencordInstallerCli -Destination ${quotePs(mismatchDestination)} -Url ${quotePs(url)} -ExpectedSha256 '${"0".repeat(64)}' | Out-Null; Write-Output 'UNEXPECTED_SUCCESS' } catch { Write-Output ('ERR=' + $_.Exception.Message) }`
            ].join("; ")]);

            expect(bad.status, `${bad.stdout}\n${bad.stderr}`).toBe(0);
            expect(bad.stdout).toContain("SHA-256");
            expect(existsSync(mismatchDestination)).toBe(false);
        } finally {
            await new Promise<void>(resolvePromise => server.close(() => resolvePromise()));
        }
    }, 30_000);
});
