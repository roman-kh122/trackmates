import { describe, expect, it, vi } from "vitest";

import { type Logger } from "../logger/logger.js";
import { Mail } from "./mail.module.js";

const createLogger = (): Logger => ({
	debug: vi.fn(),
	error: vi.fn(),
	info: vi.fn(),
	warn: vi.fn(),
});

describe("Mail", () => {
	it("writes the email to the log when SMTP is not configured", async () => {
		const logger = createLogger();
		const mail = new Mail({
			config: {
				host: null,
				password: null,
				port: 1025,
				sender: "TrackMates <no-reply@trackmates.test>",
				user: null,
			},
			logger,
		});

		const isSent = await mail.send({
			email: "user@trackmates.test",
			subject: "Reset your password",
			text: "Link: http://localhost:3000/update-password?token=abc",
		});

		expect(isSent).toBe(true);
		expect(logger.info).toHaveBeenCalledWith(
			expect.stringContaining("update-password?token=abc"),
		);
	});

	it("throws a mail error when the SMTP server is unreachable", async () => {
		const logger = createLogger();
		const mail = new Mail({
			config: {
				host: "127.0.0.1",
				password: null,
				port: 1,
				sender: "TrackMates <no-reply@trackmates.test>",
				user: null,
			},
			logger,
		});

		await expect(
			mail.send({ email: "user@trackmates.test", subject: "s", text: "t" }),
		).rejects.toThrow("Sending mail failed.");
		expect(logger.error).toHaveBeenCalled();
	});
});
