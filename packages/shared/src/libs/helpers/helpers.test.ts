import { describe, expect, it } from "vitest";

import { configureString } from "./configure-string/configure-string.helper.js";
import { getPercentage } from "./get-percentage/get-percentage.helper.js";
import { getSanitizedHtml } from "./get-sanitized-html/get-sanitized-html.helper.js";
import { getShiftedDate } from "./get-shifted-date/get-shifted-date.helper.js";
import { getSizeInBytes } from "./get-size-in-bytes/get-size-in-bytes.helper.js";
import { getValueByPath } from "./get-value-by-path/get-value-by-path.helper.js";

describe("configureString", () => {
	it("replaces route parameters", () => {
		expect(
			configureString("/users/", ":id", "/courses/:courseId", {
				courseId: "5",
				id: "1",
			}),
		).toBe("/users/1/courses/5");
	});
});

describe("getPercentage", () => {
	it("calculates percentage", () => {
		expect(getPercentage({ part: 1, total: 4 })).toBe(25);
	});

	it("returns 0 for empty total instead of dividing by zero", () => {
		expect(getPercentage({ part: 1, total: 0 })).toBe(0);
	});
});

describe("getSizeInBytes", () => {
	it("converts megabytes to bytes", () => {
		expect(getSizeInBytes(2)).toBe(2 * 1024 * 1024);
	});
});

describe("getShiftedDate", () => {
	it("adds months to a date", () => {
		expect(getShiftedDate("2026-01-15T00:00:00.000Z", { month: 1 })).toBe(
			"2026-02-15T00:00:00.000Z",
		);
	});

	it("returns the same date without shift", () => {
		expect(getShiftedDate("2026-01-15T00:00:00.000Z", {})).toBe(
			"2026-01-15T00:00:00.000Z",
		);
	});
});

describe("getValueByPath", () => {
	it("reads nested values", () => {
		expect(
			getValueByPath(
				{ user: { details: { name: "Ann" } } },
				"user.details.name",
			),
		).toBe("Ann");
	});

	it("returns undefined for a missing path", () => {
		expect(
			getValueByPath({ user: {} } as { user: { name?: string } }, "user.name"),
		).toBeUndefined();
	});
});

describe("getSanitizedHtml", () => {
	it("removes scripts (XSS protection)", () => {
		expect(getSanitizedHtml('<p>hi</p><script>alert("x")</script>')).toBe(
			"<p>hi</p>",
		);
	});
});
