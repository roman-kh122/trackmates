import { describe, expect, it } from "vitest";

import { checkIfWhiteRoute } from "./check-if-white-route.helper.js";
import { getApiEndpoint } from "./get-api-endpoint.helper.js";

const WHITE_ROUTES = ["/auth/sign-in", "/auth/sign-up"];

describe("getApiEndpoint", () => {
	it("extracts the endpoint from a versioned api url", () => {
		expect(getApiEndpoint("/api/v1/auth/sign-in")).toBe("/auth/sign-in");
		expect(getApiEndpoint("/api/v2/users/1?x=1")).toBe("/users/1?x=1");
	});

	it("returns null for non-api urls", () => {
		expect(getApiEndpoint("/health")).toBeNull();
		expect(getApiEndpoint("/uploads/a.png")).toBeNull();
	});
});

describe("checkIfWhiteRoute", () => {
	it("allows public api routes", () => {
		expect(checkIfWhiteRoute("/api/v1/auth/sign-in", WHITE_ROUTES)).toBe(true);
	});

	it("requires authorization for other api routes", () => {
		expect(checkIfWhiteRoute("/api/v1/users/1", WHITE_ROUTES)).toBe(false);
	});

	it("allows non-api routes (static files, health, metrics)", () => {
		expect(checkIfWhiteRoute("/metrics", WHITE_ROUTES)).toBe(true);
		expect(checkIfWhiteRoute("/", WHITE_ROUTES)).toBe(true);
	});
});
