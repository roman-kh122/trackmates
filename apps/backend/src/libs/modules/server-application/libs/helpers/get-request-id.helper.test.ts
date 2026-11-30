import { describe, expect, it } from "vitest";

import { getRequestId } from "./get-request-id.helper.js";

const UUID_PATTERN =
	/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

describe("getRequestId", () => {
	it("keeps the id from the incoming header", () => {
		expect(getRequestId("abc-123")).toBe("abc-123");
	});

	it("takes the first value of a repeated header", () => {
		expect(getRequestId(["first", "second"])).toBe("first");
	});

	it("generates a uuid when the header is missing", () => {
		expect(getRequestId(undefined)).toMatch(UUID_PATTERN);
		expect(getRequestId("")).toMatch(UUID_PATTERN);
	});

	it("ignores too long ids", () => {
		expect(getRequestId("x".repeat(129))).toMatch(UUID_PATTERN);
	});
});
