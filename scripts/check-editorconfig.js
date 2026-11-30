/**
 * Checks that project files follow .editorconfig:
 * charset (utf-8, no BOM), end_of_line, insert_final_newline,
 * trim_trailing_whitespace and indent_style of leading indentation.
 *
 * Usage: node scripts/check-editorconfig.js
 */
import { parse } from "editorconfig";
import { glob, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const PATTERNS = [
	"**/*.{ts,tsx,js,mjs,cjs,json,css,html,md,yml,yaml,sh,properties,puml}",
	"**/Dockerfile",
	"**/.editorconfig",
];
const IGNORED = [
	"node_modules",
	"build",
	"coverage",
	"dev-dist",
	".git",
	"docs/lab1/profiles",
	"docs/lab1/results",
];

const BOM = "﻿";
const UTF8_BOM_CHAR_CODE = 0xfe_ff;

/**
 * @param {string} path
 * @returns {boolean}
 */
const isIgnored = (path) =>
	path
		.split(/[/\\]/)
		.some((part, index, parts) =>
			IGNORED.some(
				(ignored) =>
					ignored === part || parts.slice(0, index + 1).join("/") === ignored,
			),
		);

/**
 * @param {string} content
 * @param {Record<string, unknown>} config
 * @returns {string[]}
 */
const check = (content, config) => {
	/** @type {string[]} */
	const errors = [];

	if (
		config["charset"] === "utf-8" &&
		content.codePointAt(0) === UTF8_BOM_CHAR_CODE
	) {
		errors.push("file starts with BOM, but charset = utf-8");
	}

	const body = content.startsWith(BOM) ? content.slice(1) : content;

	if (config["end_of_line"] === "lf" && body.includes("\r\n")) {
		errors.push("CRLF line endings, but end_of_line = lf");
	}

	if (
		config["insert_final_newline"] === true &&
		body.length > 0 &&
		!body.endsWith("\n")
	) {
		errors.push("no final newline");
	}

	const lines = body.split(/\r?\n/);

	for (const [index, line] of lines.entries()) {
		const lineNumber = index + 1;

		if (
			config["trim_trailing_whitespace"] === true &&
			(line.endsWith(" ") || line.endsWith("\t"))
		) {
			errors.push(`line ${String(lineNumber)}: trailing whitespace`);
		}

		const indentation = /^[\t ]*/.exec(line)?.[0] ?? "";

		if (
			config["indent_style"] === "tab" &&
			/^ {2,}/.test(indentation) &&
			!/^ +\*/.test(line)
		) {
			errors.push(
				`line ${String(lineNumber)}: indented with spaces, but indent_style = tab`,
			);
		}

		if (config["indent_style"] === "space" && indentation.includes("\t")) {
			errors.push(
				`line ${String(lineNumber)}: indented with tabs, but indent_style = space`,
			);
		}
	}

	return errors;
};

let checkedFiles = 0;
let failedFiles = 0;

for await (const file of glob(PATTERNS, { cwd: ROOT })) {
	if (isIgnored(file)) {
		continue;
	}

	const path = resolve(ROOT, file);
	const config = await parse(path);
	const errors = check(await readFile(path, "utf8"), config);
	checkedFiles++;

	if (errors.length > 0) {
		failedFiles++;
		console.error(`${relative(ROOT, path)}:`);

		for (const error of errors.slice(0, 5)) {
			console.error(`  ${error}`);
		}

		if (errors.length > 5) {
			console.error(`  … and ${String(errors.length - 5)} more`);
		}
	}
}

console.log(
	`Checked ${String(checkedFiles)} files, ${String(failedFiles)} with .editorconfig violations.`,
);

if (failedFiles > 0) {
	process.exitCode = 1;
}
