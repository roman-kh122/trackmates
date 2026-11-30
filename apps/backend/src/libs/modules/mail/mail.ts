import { config } from "../config/config.js";
import { logger } from "../logger/logger.js";
import { Mail } from "./mail.module.js";

const mail = new Mail({
	config: {
		host: config.ENV.MAIL.SMTP_HOST,
		password: config.ENV.MAIL.SMTP_PASSWORD,
		port: config.ENV.MAIL.SMTP_PORT,
		sender: config.ENV.MAIL.SENDER,
		user: config.ENV.MAIL.SMTP_USER,
	},
	logger,
});

export { mail };
export { type Mail } from "./mail.module.js";
