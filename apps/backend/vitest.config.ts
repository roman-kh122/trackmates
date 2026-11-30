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
			exclude: ["src/db/migrations/**", "src/**/*.test.ts"],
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
