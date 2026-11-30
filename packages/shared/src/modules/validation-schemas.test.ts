import { describe, expect, it } from "vitest";

import { authForgotPassword } from "./auth/libs/validation-schemas/auth-forgot-password.validation-schema.js";
import { chatIdParameter } from "./chats/libs/validation-schemas/chat-id-parameter.validation-schema.js";
import { friendGetAllQuery } from "./friends/libs/validation-schemas/friend-get-all-query.validation-schema.js";
import { userProfile } from "./users/libs/validation-schemas/user-profile.validation-schema.js";
import { userSignUp } from "./users/libs/validation-schemas/user-sign-up.validation-schema.js";
import { userSignIn } from "./users/libs/validation-schemas/user-sign-in.validation-schema.js";

const validSignUp = {
	email: "john.doe@trackmates.test",
	firstName: "John",
	lastName: "Doe",
	password: "Password123!",
};

describe("userSignUp validation schema", () => {
	it("accepts valid data", () => {
		expect(userSignUp.safeParse(validSignUp).success).toBe(true);
	});

	it("rejects an invalid email", () => {
		const result = userSignUp.safeParse({
			...validSignUp,
			email: "not-an-email",
		});

		expect(result.success).toBe(false);
		expect(
			result.error?.issues.some((issue) => issue.path[0] === "email"),
		).toBe(true);
	});

	it("rejects a too short password", () => {
		const result = userSignUp.safeParse({ ...validSignUp, password: "Ab1!" });

		expect(result.success).toBe(false);
		expect(
			result.error?.issues.some((issue) => issue.path[0] === "password"),
		).toBe(true);
	});

	it("rejects names with digits", () => {
		expect(
			userSignUp.safeParse({ ...validSignUp, firstName: "J0hn" }).success,
		).toBe(false);
	});
});

describe("userProfile validation schema", () => {
	const profile = {
		firstName: "John",
		lastName: "Doe",
		nickname: "john_doe",
		sex: "male",
	};

	it("accepts a valid profile", () => {
		expect(userProfile.safeParse(profile).data).toEqual(profile);
	});

	it("converts an empty nickname to null", () => {
		expect(
			userProfile.safeParse({ ...profile, nickname: "" }).data?.nickname,
		).toBeNull();
	});

	it("rejects an unknown sex value", () => {
		expect(userProfile.safeParse({ ...profile, sex: "unknown" }).success).toBe(
			false,
		);
	});

	it("rejects a nickname with uppercase letters", () => {
		expect(
			userProfile.safeParse({ ...profile, nickname: "John_Doe" }).success,
		).toBe(false);
	});
});

describe("chatIdParameter validation schema", () => {
	it("coerces a string id from the url to a number", () => {
		expect(chatIdParameter.parse({ chatId: "12" })).toEqual({ chatId: 12 });
	});

	it("rejects ids below the minimum", () => {
		expect(chatIdParameter.safeParse({ chatId: "0" }).success).toBe(false);
	});
});

describe("friendGetAllQuery validation schema", () => {
	it("coerces pagination parameters", () => {
		expect(friendGetAllQuery.parse({ count: "10", page: "1" })).toEqual({
			count: 10,
			page: 1,
		});
	});

	it("rejects page 0", () => {
		expect(
			friendGetAllQuery.safeParse({ count: "10", page: "0" }).success,
		).toBe(false);
	});
});

describe("ReDoS-safe validation rules", () => {
	it("allows at most one hyphen and one apostrophe in names", () => {
		expect(
			userSignUp.safeParse({ ...validSignUp, lastName: "Smith-Jones" }).success,
		).toBe(true);
		expect(
			userSignUp.safeParse({ ...validSignUp, lastName: "Smith-Jo-nes" })
				.success,
		).toBe(false);
		expect(
			userSignUp.safeParse({ ...validSignUp, lastName: "O'Neil" }).success,
		).toBe(true);
		expect(
			userSignUp.safeParse({ ...validSignUp, lastName: "O'Ne'il" }).success,
		).toBe(false);
	});

	it("rejects consecutive dots in the email domain", () => {
		expect(
			userSignUp.safeParse({ ...validSignUp, email: "john@trackmates..test" })
				.success,
		).toBe(false);
	});

	it("validates a long malicious name in linear time", () => {
		const startedAt = performance.now();
		userSignUp.safeParse({
			...validSignUp,
			firstName: `${"a".repeat(50_000)}-`,
		});
		expect(performance.now() - startedAt).toBeLessThan(200);
	});
});

describe("email domain check in sign-in and forgot-password schemas", () => {
	it("rejects consecutive dots or hyphens in the domain", () => {
		expect(
			userSignIn.safeParse({
				email: "john@trackmates--x.test",
				password: "Password123!",
			}).success,
		).toBe(false);
		expect(
			authForgotPassword.safeParse({ email: "john@trackmates..test" }).success,
		).toBe(false);
	});

	it("accepts a valid email", () => {
		expect(
			userSignIn.safeParse({
				email: "john@trackmates.test",
				password: "Password123!",
			}).success,
		).toBe(true);
		expect(
			authForgotPassword.safeParse({ email: "john@trackmates.test" }).success,
		).toBe(true);
	});
});
