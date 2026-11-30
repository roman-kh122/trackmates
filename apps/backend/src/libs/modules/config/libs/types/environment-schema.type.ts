import { type AppEnvironment } from "~/libs/enums/enums.js";
import { type ValueOf } from "~/libs/types/types.js";

type EnvironmentSchema = {
	APP: {
		ENVIRONMENT: ValueOf<typeof AppEnvironment>;
		HOST: string;
		PORT: number;
	};
	DB: {
		CONNECTION_STRING: string;
		DIALECT: string;
		POOL_MAX: number;
		POOL_MIN: number;
		SSL: boolean;
	};
	EDX: {
		URL: string;
	};
	FILES: {
		UPLOADS_DIR: string;
	};
	JWT: {
		ALGORITHM: string;
		EXPIRES_IN: string;
		SECRET: string;
	};
	MAIL: {
		SENDER: string;
		SMTP_HOST: null | string;
		SMTP_PASSWORD: null | string;
		SMTP_PORT: number;
		SMTP_USER: null | string;
	};
	OBSERVABILITY: {
		LOG_FILE: null | string;
		LOG_FORMAT: "json" | "pretty" | null;
		LOG_LEVEL: string;
		RUNTIME_STATS_INTERVAL_MS: number;
	};
	OPENAI: {
		API_KEY: string;
		MODEL: string;
	};
	STRIPE: {
		SECRET_KEY: string;
	};
	UDEMY: {
		CLIENT_ID: string;
		CLIENT_SECRET: string;
		URL: string;
	};
	UPDATE_PASSWORD: {
		JWT: {
			ALGORITHM: string;
			EXPIRES_IN: string;
			SECRET: string;
		};
		LINK: string;
	};
};

export { type EnvironmentSchema };
