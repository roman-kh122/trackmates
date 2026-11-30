import { describe, expect, it } from "vitest";

import { BaseToken } from "./base-token.module.js";

const secret = new TextEncoder().encode("test-secret-key-for-unit-tests");

describe("BaseToken", () => {
	it("creates a token that can be verified", async () => {
		const token = new BaseToken<{ userId: number }>({
			algorithm: "HS256",
			expiresIn: "1h",
			secret,
		});

		const jwt = await token.create({ userId: 7 });
		const { payload } = await token.verify(jwt);

		expect(payload.userId).toBe(7);
		expect(payload.exp).toBeGreaterThan(Date.now() / 1000);
	});

	it("rejects a token signed with another secret", async () => {
		const token = new BaseToken<{ userId: number }>({
			algorithm: "HS256",
			expiresIn: "1h",
			secret,
		});
		const anotherToken = new BaseToken<{ userId: number }>({
			algorithm: "HS256",
			expiresIn: "1h",
			secret: new TextEncoder().encode("another-secret"),
		});

		const jwt = await anotherToken.create({ userId: 7 });

		await expect(token.verify(jwt)).rejects.toThrow();
	});

	it("rejects an expired token", async () => {
		const token = new BaseToken<{ userId: number }>({
			algorithm: "HS256",
			expiresIn: "-1s",
			secret,
		});

		const jwt = await token.create({ userId: 7 });

		await expect(token.verify(jwt)).rejects.toThrow();
	});
});
