import { defineConfig } from "vitest/config";

const config = defineConfig({
	test: {
		coverage: {
			exclude: ["src/**/*.test.ts"],
			include: ["src/**/*.ts"],
			provider: "v8",
			reporter: ["text-summary", "lcov"],
			reportsDirectory: "coverage",
		},
		environment: "node",
		include: ["src/**/*.test.ts"],
	},
});

export default config;
