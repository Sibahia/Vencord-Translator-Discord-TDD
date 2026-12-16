/*
 * Repository invariants. These tests encode rules that are easy to break
 * silently, so a failing test is the reminder.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");

function read(path: string): string {
    return readFileSync(join(root, path), "utf8");
}

function walk(directory: string): string[] {
    const entries = readdirSync(join(root, directory));
    return entries.flatMap(entry => {
        const relative = join(directory, entry);
        return statSync(join(root, relative)).isDirectory() ? walk(relative) : [relative];
    });
}

describe("repository invariants", () => {
    it("keeps AGENTS.md small enough to stay always-on", () => {
        const lines = read("AGENTS.md").trimEnd().split("\n").length;
        expect(lines).toBeLessThanOrEqual(70);
    });

    it("pins the upstream snapshot", () => {
        const lock = JSON.parse(read("vencord.lock.json"));
        expect(lock.repository).toBe("Vendicated/Vencord");
        expect(lock.commit).toMatch(/^[0-9a-f]{40}$/);
        expect(Object.keys(lock.files)).toEqual(
            expect.arrayContaining(["index.tsx", "settings.tsx", "utils.ts", "native.ts"])
        );
    });

    it("uses the contributor's Discord id for the plugin author avatar", () => {
        expect(read("plugin/src/smartTranslate/index.tsx")).toContain(
            'authors: [{ name: "Sibahia", id: 151008460304023562n }]'
        );
    });

    it("adds no runtime dependencies", () => {
        const pkg = JSON.parse(read("package.json"));
        expect(pkg.dependencies ?? {}).toEqual({});
    });

    it("keeps core and providers free of Vencord, React and DOM imports", () => {
        const files = [...walk("plugin/src/smartTranslate/core"), ...walk("plugin/src/smartTranslate/providers")]
            .filter(file => file.endsWith(".ts"));

        expect(files.length).toBeGreaterThan(5);

        for (const file of files) {
            const source = read(file);
            for (const forbidden of ["@webpack/common", "@vencord/", "react", "@api/", "@utils/"]) {
                expect(source, `${file} must not import ${forbidden}`).not.toContain(`"${forbidden}`);
            }
        }
    });

    it("documents every project skill", () => {
        const skills = readdirSync(join(root, ".opencode/skills"));
        const workflow = read("docs/workflow.md");

        expect(skills).toHaveLength(6);
        for (const skill of skills) {
            expect(workflow).toContain(skill);
        }
    });

    it("protects release tags without a bypass actor", () => {
        const ruleset = JSON.parse(read(".github/rulesets/tags.json")) as {
            target: string;
            enforcement: string;
            conditions: { ref_name: { include: string[]; }; };
            rules: { type: string; }[];
            bypass_actors: unknown[];
        };

        expect(ruleset.target).toBe("tag");
        expect(ruleset.enforcement).toBe("active");
        expect(ruleset.conditions.ref_name.include).toContain("refs/tags/v*");
        expect(ruleset.rules.map(rule => rule.type)).toEqual(expect.arrayContaining(["deletion", "update"]));
        expect(ruleset.bypass_actors).toEqual([]);
    });
});
