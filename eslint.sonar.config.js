/**
 * Local static analysis with SonarJS rules only (the same analyzer that
 * SonarQube / SonarCloud use for JavaScript and TypeScript).
 *
 * Usage: npm run lint:sonar
 */
import tsParser from "@typescript-eslint/parser";
import sonarjs from "eslint-plugin-sonarjs";

/** @typedef {import("eslint").Linter.Config} */
let Config;

/** @type {Config[]} */
const config = [
	{
		ignores: [
			"**/build/**",
			"**/coverage/**",
			"**/node_modules/**",
			"**/*.d.ts",
			"apps/backend/src/db/migrations/**",
		],
	},
	{
		files: [
			"apps/backend/src/**/*.ts",
			"apps/backend/scripts/**/*.ts",
			"apps/frontend/src/**/*.{ts,tsx}",
			"packages/shared/src/**/*.ts",
		],
		languageOptions: {
			parser: tsParser,
			parserOptions: {
				ecmaFeatures: { jsx: true },
				projectService: true,
			},
		},
		linterOptions: {
			reportUnusedDisableDirectives: "off",
		},
		plugins: { sonarjs },
		rules: sonarjs.configs.recommended.rules,
	},
];

export default config;
