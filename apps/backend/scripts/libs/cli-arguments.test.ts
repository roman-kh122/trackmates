import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { getLocalUrl, getSafeLabel, resolveSafePath } from "./cli-arguments.js";

const REPOSITORY_ROOT = resolve(import.meta.dirname, "../../../..");

describe("resolveSafePath", () => {
	it("allows paths inside the repository", () => {
		const path = join(REPOSITORY_ROOT, "docs", "lab1", "results");

		expect(resolveSafePath(path)).toBe(path);
	});

	it("allows paths inside the OS temp directory", () => {
		const path = join(tmpdir(), "trackmates-test");

		expect(resolveSafePath(path)).toBe(resolve(path));
	});

	it("rejects path traversal outside the repository", () => {
		expect(() =>
			resolveSafePath(join(REPOSITORY_ROOT, "..", "..", "secret.txt")),
		).toThrow("Path must be inside the repository");
	});
});

describe("getSafeLabel", () => {
	it("accepts file name friendly labels", () => {
		expect(getSafeLabel("baseline-2026.v1_test")).toBe("baseline-2026.v1_test");
	});

	it.each(["../evil", "a/b", "a\\b", ".hidden", "", "x".repeat(101)])(
		"rejects unsafe label %j",
		(label) => {
			expect(() => getSafeLabel(label)).toThrow("Invalid label");
		},
	);
});

describe("getLocalUrl", () => {
	it.each([
		["http://localhost:3001/", "http://localhost:3001"],
		["http://127.0.0.1:3101", "http://127.0.0.1:3101"],
		["https://[::1]:8443/path", "https://[::1]:8443"],
	])("accepts local url %s", (input, origin) => {
		expect(getLocalUrl(input)).toBe(origin);
	});

	it.each([
		"http://example.com",
		"http://169.254.169.254/latest/meta-data",
		"ftp://localhost",
		"file:///etc/passwd",
	])("rejects non-local url %s", (input) => {
		expect(() => getLocalUrl(input)).toThrow("Only a local backend");
	});
});
