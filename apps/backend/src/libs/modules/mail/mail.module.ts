import { type Transporter, createTransport } from "nodemailer";

import { HTTPCode } from "../http/http.js";
import { type Logger } from "../logger/logger.js";
import { MailErrorMessage } from "./libs/enums/enums.js";
import { MailError } from "./libs/exceptions/exceptions.js";

type Constructor = {
	config: {
		host: null | string;
		password: null | string;
		port: number;
		sender: string;
		user: null | string;
	};
	logger: Logger;
};

class Mail {
	private logger: Logger;
	private sender: string;
	private transporter: null | Transporter;

	public constructor({
		config: { host, password, port, sender, user },
		logger,
	}: Constructor) {
		this.logger = logger;
		this.sender = sender;

		this.transporter = host
			? createTransport({
					auth: user ? { pass: password ?? "", user } : undefined,
					host,
					port,
				})
			: null;
	}

	public async send({
		email,
		subject,
		text,
	}: {
		email: string;
		subject: string;
		text: string;
	}): Promise<boolean> {
		if (!this.transporter) {
			this.logger.info(
				`[Mail] SMTP is not configured, email is not sent. To: ${email}; Subject: ${subject}; Text: ${text}`,
			);

			return true;
		}

		try {
			await this.transporter.sendMail({
				from: this.sender,
				subject,
				text,
				to: email,
			});
		} catch (error) {
			this.logger.error(
				`${MailErrorMessage.SENDING_MAIL_FAILED} ${(error as Error).message}`,
			);

			throw new MailError({
				message: MailErrorMessage.SENDING_MAIL_FAILED,
				status: HTTPCode.INTERNAL_SERVER_ERROR,
			});
		}

		return true;
	}
}

export { Mail };
