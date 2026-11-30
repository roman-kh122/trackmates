import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const config = defineConfig({
	resolve: {
		alias: {
			"~": fileURLToPath(new URL("src", import.meta.url)),
		},
	},
	test: {
		coverage: {
			exclude: ["src/db/migrations/**", "**/*.test.ts"],
			include: ["src/**/*.ts", "scripts/libs/**/*.ts"],
			provider: "v8",
			// Paths in lcov.info relative to the repository root (as SonarQube expects).
			reporter: ["text-summary", ["lcov", { projectRoot: "../.." }]],
			reportsDirectory: "coverage",
		},
		environment: "node",
		include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
	},
});

export default config;
