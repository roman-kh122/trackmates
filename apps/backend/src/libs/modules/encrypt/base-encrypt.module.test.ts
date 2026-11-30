import { describe, expect, it } from "vitest";

import { BaseEncrypt } from "./base-encrypt.module.js";

describe("BaseEncrypt", () => {
	const encrypt = new BaseEncrypt();

	it("hashes a password with a random salt", async () => {
		const first = await encrypt.encrypt("Password123!");
		const second = await encrypt.encrypt("Password123!");

		expect(first.hash).not.toBe("Password123!");
		expect(first.salt).not.toBe(second.salt);
		expect(first.hash).not.toBe(second.hash);
	});

	it("accepts the correct password and rejects a wrong one", async () => {
		const { hash, salt } = await encrypt.encrypt("Password123!");

		await expect(
			encrypt.compare({ password: "Password123!", passwordHash: hash, salt }),
		).resolves.toBe(true);
		await expect(
			encrypt.compare({ password: "wrong", passwordHash: hash, salt }),
		).resolves.toBe(false);
	});
});
