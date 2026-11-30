import { defineConfig } from "vitest/config";

const config = defineConfig({
	test: {
		coverage: {
			exclude: ["src/**/*.test.ts"],
			include: ["src/**/*.ts"],
			provider: "v8",
			// Paths in lcov.info relative to the repository root (as SonarQube expects).
			reporter: ["text-summary", ["lcov", { projectRoot: "../.." }]],
			reportsDirectory: "coverage",
		},
		environment: "node",
		include: ["src/**/*.test.ts"],
	},
});

export default config;
