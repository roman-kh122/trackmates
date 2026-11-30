import convict, { type Config as LibraryConfig } from "convict";
import { config } from "dotenv";

import { AppEnvironment } from "~/libs/enums/enums.js";
import { type Logger } from "~/libs/modules/logger/logger.js";

import { type Config, type EnvironmentSchema } from "./libs/types/types.js";

class BaseConfig implements Config {
	private logger: Logger;

	public ENV: EnvironmentSchema;

	public constructor(logger: Logger) {
		this.logger = logger;

		config({ quiet: true });

		this.envSchema.load({});
		this.envSchema.validate({
			allowed: "strict",
			output: (message) => {
				this.logger.info(message);
			},
		});

		this.ENV = this.envSchema.getProperties();
		this.logger.info(".env file found and successfully parsed!");
	}

	private get envSchema(): LibraryConfig<EnvironmentSchema> {
		return convict<EnvironmentSchema>({
			APP: {
				ENVIRONMENT: {
					default: null,
					doc: "Application environment",
					env: "NODE_ENV",
					format: Object.values(AppEnvironment),
				},
				HOST: {
					default: null,
					doc: "Host for server app",
					env: "HOST",
					format: String,
				},
				PORT: {
					default: null,
					doc: "Port for incoming connections",
					env: "PORT",
					format: Number,
				},
			},
			DB: {
				CONNECTION_STRING: {
					default: null,
					doc: "Database connection string",
					env: "DB_CONNECTION_STRING",
					format: String,
				},
				DIALECT: {
					default: null,
					doc: "Database dialect",
					env: "DB_DIALECT",
					format: String,
				},
				POOL_MAX: {
					default: null,
					doc: "Database pool max count",
					env: "DB_POOL_MAX",
					format: Number,
				},
				POOL_MIN: {
					default: null,
					doc: "Database pool min count",
					env: "DB_POOL_MIN",
					format: Number,
				},
				SSL: {
					default: false,
					doc: "Use SSL for the database connection (needed for most cloud databases)",
					env: "DB_SSL",
					format: Boolean,
				},
			},
			EDX: {
				URL: {
					default: null,
					doc: "edX API url",
					env: "EDX_URL",
					format: String,
				},
			},
			FILES: {
				UPLOADS_DIR: {
					default: "uploads",
					doc: "Directory where uploaded files are stored on disk",
					env: "UPLOADS_DIR",
					format: String,
				},
			},
			JWT: {
				ALGORITHM: {
					default: null,
					doc: "Algorithm for token generation",
					env: "TOKEN_ALGORITHM",
					format: String,
				},
				EXPIRES_IN: {
					default: null,
					doc: "Token expiration time",
					env: "TOKEN_EXPIRES_IN",
					format: String,
				},
				SECRET: {
					default: null,
					doc: "Secret key for token generation",
					env: "SECRET_KEY",
					format: String,
				},
			},
			MAIL: {
				SENDER: {
					default: "TrackMates <no-reply@trackmates.local>",
					doc: "Sender address for outgoing emails",
					env: "MAIL_SENDER",
					format: String,
				},
				SMTP_HOST: {
					default: null,
					doc: "SMTP host. If empty, emails are written to the log instead of being sent",
					env: "SMTP_HOST",
					format: String,
					nullable: true,
				},
				SMTP_PASSWORD: {
					default: null,
					doc: "SMTP password",
					env: "SMTP_PASSWORD",
					format: String,
					nullable: true,
				},
				SMTP_PORT: {
					default: 1025,
					doc: "SMTP port",
					env: "SMTP_PORT",
					format: Number,
				},
				SMTP_USER: {
					default: null,
					doc: "SMTP user",
					env: "SMTP_USER",
					format: String,
					nullable: true,
				},
			},
			OBSERVABILITY: {
				LOG_FILE: {
					default: null,
					doc: "Optional path to a file where JSON logs are duplicated",
					env: "LOG_FILE",
					format: String,
					nullable: true,
				},
				LOG_FORMAT: {
					default: null,
					doc: "Log format: pretty or json (default: pretty for local, json otherwise)",
					env: "LOG_FORMAT",
					format: ["pretty", "json"],
					nullable: true,
				},
				LOG_LEVEL: {
					default: "info",
					doc: "Minimal log level",
					env: "LOG_LEVEL",
					format: [
						"trace",
						"debug",
						"info",
						"warn",
						"error",
						"fatal",
						"silent",
					],
				},
				RUNTIME_STATS_INTERVAL_MS: {
					default: 0,
					doc: "How often to log runtime stats (CPU, memory, event loop), 0 disables it",
					env: "RUNTIME_STATS_INTERVAL_MS",
					format: "nat",
				},
			},
			OPENAI: {
				API_KEY: {
					default: null,
					doc: "OpenAI API key",
					env: "OPENAI_API_KEY",
					format: String,
				},
				MODEL: {
					default: null,
					doc: "OpenAI model",
					env: "OPENAI_MODEL",
					format: String,
				},
			},
			STRIPE: {
				SECRET_KEY: {
					default: null,
					doc: "Stripe secret key",
					env: "STRIPE_SECRET_KEY",
					format: String,
				},
			},
			UDEMY: {
				CLIENT_ID: {
					default: null,
					doc: "Udemy Affiliate ClientId",
					env: "UDEMY_CLIENT_ID",
					format: String,
				},
				CLIENT_SECRET: {
					default: null,
					doc: "Udemy Affiliate ClientSecret",
					env: "UDEMY_CLIENT_SECRET",
					format: String,
				},
				URL: {
					default: null,
					doc: "API url",
					env: "UDEMY_URL",
					format: String,
				},
			},
			UPDATE_PASSWORD: {
				JWT: {
					ALGORITHM: {
						default: null,
						doc: "Algorithm for token generation",
						env: "UPDATE_PASSWORD_TOKEN_ALGORITHM",
						format: String,
					},
					EXPIRES_IN: {
						default: null,
						doc: "Token expiration time",
						env: "UPDATE_PASSWORD_TOKEN_EXPIRES_IN",
						format: String,
					},
					SECRET: {
						default: null,
						doc: "Secret key for token generation",
						env: "UPDATE_PASSWORD_SECRET_KEY",
						format: String,
					},
				},
				LINK: {
					default: null,
					doc: "Update password base link",
					env: "UPDATE_PASSWORD_LINK",
					format: String,
				},
			},
		});
	}
}

export { BaseConfig };
