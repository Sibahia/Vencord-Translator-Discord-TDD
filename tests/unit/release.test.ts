/*
 * Release packaging contract: artifacts, compression, determinism and checksums.
 * Runs the real scripts/package-release.mjs entry point against fixture trees.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { inflateRawSync } from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

const repoRoot = join(import.meta.dirname, "..", "..");
const packager = join(repoRoot, "scripts", "package-release.mjs");

interface ZipEntry {
    name: string;
    method: number;
    data: Buffer;
}

function readZip(buffer: Buffer): Map<string, ZipEntry> {
    let eocd = -1;
    for (let i = buffer.length - 22; i >= 0; i--) {
        if (buffer.readUInt32LE(i) === 0x06054b50) {
            eocd = i;
            break;
        }
    }
    if (eocd < 0) throw new Error("End of central directory not found");

    const count = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);
    const entries = new Map<string, ZipEntry>();

    for (let i = 0; i < count; i++) {
        if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error("Bad central directory header");
        const method = buffer.readUInt16LE(offset + 10);
        const compressedSize = buffer.readUInt32LE(offset + 20);
        const nameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        const localOffset = buffer.readUInt32LE(offset + 42);
        const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");

        if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`Bad local header for ${name}`);
        const localNameLength = buffer.readUInt16LE(localOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localOffset + 28);
        const start = localOffset + 30 + localNameLength + localExtraLength;
        const raw = buffer.subarray(start, start + compressedSize);
        const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
        entries.set(name, { name, method, data });

        offset += 46 + nameLength + extraLength + commentLength;
    }

    return entries;
}

const tempDirs: string[] = [];

function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "smarttranslate-release-"));
    tempDirs.push(dir);
    return dir;
}

function write(path: string, content: string | Buffer): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
}

function makeFixture(): string {
    const root = makeTempDir();
    write(join(root, "package.json"), JSON.stringify({ name: "smarttranslate", version: "9.9.9" }));
    write(join(root, "LICENSE"), "GPL-3.0-or-later\n");
    write(join(root, "NOTICE"), "SmartTranslate NOTICE\n");

    write(join(root, "scripts", "install", "Install.cmd"), "@echo off\r\necho fixture\r\n");
    write(join(root, "scripts", "install", "install.ps1"), "# fixture installer\n");
    write(join(root, "scripts", "install", "INSTALL.txt"), "fixture instructions\n");

    write(join(root, ".vencord", "dist", "patcher.js"), "patcher loader ".repeat(200));
    write(join(root, ".vencord", "dist", "renderer.js"), "renderer code ".repeat(200));
    write(join(root, ".vencord", "dist", "preload.js"), "preload code ".repeat(100));
    write(join(root, ".vencord", "dist", "renderer.js.LEGAL.txt"), "third party licenses\n");
    write(join(root, ".vencord", "dist", "renderer.js.map"), "source map");
    write(join(root, ".vencord", "dist", "Installer", "installer.js"), "must be excluded");

    write(join(root, "plugin", "src", "smartTranslate", "index.tsx"), "export default {};\n");
    write(join(root, "plugin", "src", "smartTranslate", "core", "engine.ts"), "export const engine = 1;\n");
    return root;
}

function runPackager(root: string, out: string): ReturnType<typeof spawnSync> & { stdout: string; stderr: string; } {
    return spawnSync(process.execPath, [packager, "--root", root, "--out", out], {
        encoding: "utf8"
    }) as ReturnType<typeof spawnSync> & { stdout: string; stderr: string; };
}

function sha256(path: string): string {
    return createHash("sha256").update(readFileSync(path)).digest("hex");
}

afterEach(() => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop();
        if (dir) rmSync(dir, { recursive: true, force: true });
    }
});

describe("release packaging", () => {
    it("writes the three archives and SHA256SUMS with the expected contents", () => {
        const root = makeFixture();
        const out = join(makeTempDir(), "artifacts");

        const result = runPackager(root, out);
        expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);

        const distZip = readZip(readFileSync(join(out, "vencord-dist.zip")));
        expect([...distZip.keys()].sort()).toEqual([
            "dist/patcher.js",
            "dist/preload.js",
            "dist/renderer.js",
            "dist/renderer.js.LEGAL.txt"
        ]);
        expect(distZip.get("dist/renderer.js.LEGAL.txt")?.data.toString()).toBe("third party licenses\n");
        expect(distZip.get("dist/renderer.js")?.method).toBe(8);

        const pluginZip = readZip(readFileSync(join(out, "smartTranslate.zip")));
        expect([...pluginZip.keys()].sort()).toEqual([
            "smartTranslate/core/engine.ts",
            "smartTranslate/index.tsx"
        ]);

        const setupPath = join(out, "SmartTranslate-Setup.zip");
        const setupZip = readZip(readFileSync(setupPath));
        expect([...setupZip.keys()].sort()).toEqual([
            "INSTALL.txt",
            "Install.cmd",
            "LICENSE",
            "NOTICE",
            "VERSION",
            "dist/patcher.js",
            "dist/preload.js",
            "dist/renderer.js",
            "dist/renderer.js.LEGAL.txt",
            "install.ps1"
        ]);
        expect(setupZip.get("VERSION")?.data.toString().trim()).toBe("9.9.9");
        expect(setupZip.get("INSTALL.txt")?.data.toString()).toBe("fixture instructions\n");
        expect(existsSync(join(out, "install.ps1"))).toBe(false);

        const sums = readFileSync(join(out, "SHA256SUMS"), "utf8").trimEnd().split("\n");
        const expectedNames = ["smartTranslate.zip", "vencord-dist.zip", "SmartTranslate-Setup.zip"];
        expect(sums.map(line => line.split("  ")[1])).toEqual(expectedNames);
        for (const line of sums) {
            const [hash, name] = line.split("  ");
            expect(hash, name).toBe(sha256(join(out, name!)));
        }
    });

    it("produces byte-identical archives on repeated runs", () => {
        const root = makeFixture();
        const first = join(makeTempDir(), "first");
        const second = join(makeTempDir(), "second");

        expect(runPackager(root, first).status).toBe(0);
        expect(runPackager(root, second).status).toBe(0);

        const names = ["smartTranslate.zip", "vencord-dist.zip", "SmartTranslate-Setup.zip", "SHA256SUMS"];
        for (const name of names) {
            expect(readFileSync(join(first, name)).equals(readFileSync(join(second, name))), name).toBe(true);
        }
    });

    it("extracts with PowerShell Expand-Archive", () => {
        const root = makeFixture();
        const out = join(makeTempDir(), "artifacts");
        expect(runPackager(root, out).status).toBe(0);

        const extract = join(makeTempDir(), "extracted");
        const pwsh = spawnSync("pwsh", [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            `Expand-Archive -LiteralPath '${join(out, "vencord-dist.zip").replace(/'/g, "''")}' -DestinationPath '${extract.replace(/'/g, "''")}'`
        ], { encoding: "utf8" });
        expect(pwsh.status, `${pwsh.stdout}\n${pwsh.stderr}`).toBe(0);
        expect(readFileSync(join(extract, "dist", "patcher.js"), "utf8")).toBe("patcher loader ".repeat(200));
        expect(readdirSync(join(extract, "dist")).sort()).toEqual([
            "patcher.js",
            "preload.js",
            "renderer.js",
            "renderer.js.LEGAL.txt"
        ]);
    });

    it("fails clearly when the Vencord build is missing", () => {
        const root = makeFixture();
        rmSync(join(root, ".vencord", "dist", "patcher.js"));

        const result = runPackager(root, join(makeTempDir(), "artifacts"));
        expect(result.status).not.toBe(0);
        expect(`${result.stdout}\n${result.stderr}`).toContain("patcher.js");
    });

    it("publishes and attests the installer artifacts from the release workflow", () => {
        const workflow = readFileSync(join(repoRoot, ".github/workflows/release.yml"), "utf8");
        expect(workflow).toContain("node scripts/package-release.mjs");
        for (const name of ["smartTranslate.zip", "vencord-dist.zip", "SmartTranslate-Setup.zip", "SHA256SUMS"]) {
            expect(workflow).toContain(name);
        }
    });

    it("ships the Windows installer with the pinned Vencord Installer CLI", () => {
        const install = readFileSync(join(repoRoot, "scripts/install/install.ps1"), "utf8");
        expect(install).toContain("$script:CliVersion = \"v1.5.2\"");
        expect(install).toContain("$script:CliSha256 = \"cec1ec06df7a90604c8d89fc32cdd6b4aa5fc9e81890bfea14fbc2d03e071556\"");

        const cmd = readFileSync(join(repoRoot, "scripts/install/Install.cmd"), "utf8");
        expect(cmd).toContain("-ExecutionPolicy Bypass");
        expect(cmd).toContain("%~dp0install.ps1");
        expect(cmd).toContain("%*");
    });
});
