import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
    resolve: {
        alias: {
            "@core": `${root}plugin/src/smartTranslate/core`,
            "@providers": `${root}plugin/src/smartTranslate/providers`,
        },
    },
    test: {
        environment: "node",
        include: ["tests/**/*.test.ts"],
        restoreMocks: true,
        clearMocks: true,
        testTimeout: 5_000,
        // One worker, no per-file sandbox: startup drops from ~6.4s to ~1.5s.
        // Safe here because no test uses `vi.mock` and every file that mutates
        // globals or timers resets them in `afterEach`. A new test that needs a
        // fresh module registry must opt into isolation with `vi.resetModules()`.
        isolate: false,
        maxWorkers: 1,
        coverage: {
            provider: "v8",
            reporter: ["text", "lcovonly"],
            include: [
                "plugin/src/smartTranslate/native.ts",
                "plugin/src/smartTranslate/core/**/*.ts",
                "plugin/src/smartTranslate/providers/**/*.ts",
            ],
            exclude: ["**/types.ts"],
            thresholds: {
                lines: 85,
                branches: 80,
                functions: 85,
                statements: 85,
            },
        },
    },
});
