import { describe, expect, it } from "vitest";

import { changeCase } from "./change-case/change-case.helper.js";
import { convertPageToZeroIndexed } from "./pagination/convert-page-to-zero-indexed/convert-page-to-zero-indexed.helper.js";

describe("changeCase", () => {
	it("converts to kebab case", () => {
		expect(changeCase("User Courses", "kebab")).toBe("user-courses");
	});

	it("converts to header case", () => {
		expect(changeCase("user-courses", "header")).toBe("User Courses");
	});
});

describe("convertPageToZeroIndexed", () => {
	it("converts 1-based page numbers to 0-based", () => {
		expect(convertPageToZeroIndexed(1)).toBe(0);
		expect(convertPageToZeroIndexed(5)).toBe(4);
	});
});
