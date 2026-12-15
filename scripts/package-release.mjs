#!/usr/bin/env node
/*
 * Packages the release artifacts with no external tools:
 *
 *   node scripts/package-release.mjs [--root <dir>] [--out <dir>]
 *
 * Writes smartTranslate.zip, vencord-dist.zip, SmartTranslate-Setup.zip and SHA256SUMS.
 * Archives are deterministic and use maximum deflate compression.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const FIXED_DOS_DATE = 0x0021; // 1980-01-01
const FIXED_DOS_TIME = 0;
const FLAG_UTF8 = 0x0800;

const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let value = i;
        for (let bit = 0; bit < 8; bit++) {
            value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
        }
        table[i] = value >>> 0;
    }
    return table;
})();

function crc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
        crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a deterministic ZIP archive. Entries are sorted by name, timestamps are fixed
 * and every entry uses deflate level 9 (or store when compression would grow it).
 *
 * @param {{ name: string; data: Buffer | string }[]} entries
 * @returns {Buffer}
 */
export function createZip(entries) {
    const prepared = entries
        .map(entry => {
            const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
            const compressed = deflateRawSync(data, { level: 9, memLevel: 9 });
            const useDeflate = compressed.length < data.length;
            return {
                name: entry.name.replaceAll("\\", "/"),
                data,
                crc: crc32(data),
                payload: useDeflate ? compressed : data,
                method: useDeflate ? 8 : 0
            };
        })
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    for (const entry of prepared) {
        const name = Buffer.from(entry.name, "utf8");

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(FLAG_UTF8, 6);
        local.writeUInt16LE(entry.method, 8);
        local.writeUInt16LE(FIXED_DOS_TIME, 10);
        local.writeUInt16LE(FIXED_DOS_DATE, 12);
        local.writeUInt32LE(entry.crc, 14);
        local.writeUInt32LE(entry.payload.length, 18);
        local.writeUInt32LE(entry.data.length, 22);
        local.writeUInt16LE(name.length, 26);
        local.writeUInt16LE(0, 28);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(0x0314, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(FLAG_UTF8, 8);
        central.writeUInt16LE(entry.method, 10);
        central.writeUInt16LE(FIXED_DOS_TIME, 12);
        central.writeUInt16LE(FIXED_DOS_DATE, 14);
        central.writeUInt32LE(entry.crc, 16);
        central.writeUInt32LE(entry.payload.length, 20);
        central.writeUInt32LE(entry.data.length, 24);
        central.writeUInt16LE(name.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
        central.writeUInt32LE(offset, 42);

        localChunks.push(local, name, entry.payload);
        centralChunks.push(central, name);
        offset += local.length + name.length + entry.payload.length;
    }

    const centralSize = centralChunks.reduce((total, chunk) => total + chunk.length, 0);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(prepared.length, 8);
    eocd.writeUInt16LE(prepared.length, 10);
    eocd.writeUInt32LE(centralSize, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

function toPosix(path) {
    return path.split(sep).join("/");
}

function walkFiles(baseDir, currentDir = baseDir) {
    const entries = readdirSync(currentDir, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const files = [];

    for (const entry of entries) {
        const fullPath = join(currentDir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === "Installer") continue;
            files.push(...walkFiles(baseDir, fullPath));
        } else if (entry.isFile()) {
            if (entry.name.endsWith(".map")) continue;
            files.push({
                name: toPosix(relative(baseDir, fullPath)),
                data: readFileSync(fullPath)
            });
        }
    }

    return files;
}

function collectPayload(dir, prefix, requiredFile) {
    if (!existsSync(dir)) {
        throw new Error(`Missing Vencord build directory: ${dir}. Run sync and build first.`);
    }

    const files = walkFiles(dir);
    const names = new Set(files.map(file => file.name));
    if (!names.has(requiredFile)) {
        throw new Error(`Missing ${requiredFile} in Vencord build: ${dir}`);
    }

    return files.map(file => ({
        name: prefix ? `${prefix}/${file.name}` : file.name,
        data: file.data
    }));
}

function sha256(data) {
    return createHash("sha256").update(data).digest("hex");
}

function parseArgs(argv) {
    const options = {
        root: repoRoot,
        outDir: join(repoRoot, "artifacts")
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--root" || arg === "--out") {
            const value = argv[++i];
            if (!value) throw new Error(`Missing value for ${arg}`);
            if (arg === "--root") {
                options.root = resolve(value);
                options.outDir = join(options.root, "artifacts");
            } else {
                options.outDir = resolve(value);
            }
        } else if (arg === "--help" || arg === "-h") {
            options.help = true;
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }

    return options;
}

export function packageRelease({ root, outDir }) {
    const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
    if (typeof version !== "string" || version.length === 0) {
        throw new Error("package.json has no version");
    }

    const distDir = join(root, ".vencord", "dist");
    const distEntries = collectPayload(distDir, "dist", "patcher.js");
    for (const required of ["dist/renderer.js", "dist/preload.js"]) {
        if (!distEntries.some(entry => entry.name === required)) {
            throw new Error(`Missing ${required} in Vencord build: ${distDir}`);
        }
    }

    const pluginDir = join(root, "plugin", "src", "smartTranslate");
    const pluginEntries = collectPayload(pluginDir, "smartTranslate", "index.tsx");

    const installerDir = join(root, "scripts", "install");
    const installerEntries = collectPayload(installerDir, "", "install.ps1");
    for (const required of ["Install.cmd", "INSTALL.txt"]) {
        if (!installerEntries.some(entry => entry.name === required)) {
            throw new Error(`Missing scripts/install/${required}`);
        }
    }

    const licensePath = join(root, "LICENSE");
    const noticePath = join(root, "NOTICE");
    if (!existsSync(licensePath) || !existsSync(noticePath)) {
        throw new Error("Missing LICENSE or NOTICE at repository root");
    }

    const setupEntries = [
        ...installerEntries,
        { name: "LICENSE", data: readFileSync(licensePath) },
        { name: "NOTICE", data: readFileSync(noticePath) },
        { name: "VERSION", data: `${version}\n` },
        ...distEntries
    ];

    const archives = [
        { name: "smartTranslate.zip", entries: pluginEntries },
        { name: "vencord-dist.zip", entries: distEntries },
        { name: "SmartTranslate-Setup.zip", entries: setupEntries }
    ];

    mkdirSync(outDir, { recursive: true });

    const sums = [];
    for (const archive of archives) {
        const buffer = createZip(archive.entries);
        writeFileSync(join(outDir, archive.name), buffer);
        sums.push(`${sha256(buffer)}  ${archive.name}`);
        console.log(`${archive.name}: ${buffer.length} bytes, ${sha256(buffer)}`);
    }

    writeFileSync(join(outDir, "SHA256SUMS"), `${sums.join("\n")}\n`);
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        console.log("Usage: node scripts/package-release.mjs [--root <dir>] [--out <dir>]");
        return;
    }
    packageRelease(options);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        main();
    } catch (error) {
        console.error(`release packaging failed: ${error.message}`);
        process.exit(1);
    }
}
