import knex, { type Knex } from "knex";
import { Model, knexSnakeCaseMappers } from "objection";

import { AppEnvironment } from "~/libs/enums/enums.js";
import { type Config } from "~/libs/modules/config/config.js";
import { type Logger } from "~/libs/modules/logger/logger.js";
import { type Metrics } from "~/libs/modules/metrics/metrics.js";

import { DatabaseTableName } from "./libs/enums/enums.js";
import { type Database } from "./libs/types/types.js";

const NANOSECONDS_IN_SECOND = 1e9;

type QueryData = { __knexQueryUid: string; method?: string };

type ConnectionPool = {
	numFree: () => number;
	numPendingAcquires: () => number;
	numUsed: () => number;
};

class BaseDatabase implements Database {
	private appConfig: Config;

	private logger: Logger;

	private metrics: Metrics;

	public constructor(config: Config, logger: Logger, metrics: Metrics) {
		this.appConfig = config;
		this.logger = logger;
		this.metrics = metrics;
	}

	private initMetrics(connection: Knex): void {
		const queryStartTimes = new Map<string, bigint>();

		const observe = (query: QueryData, status: "error" | "success"): void => {
			const startedAt = queryStartTimes.get(query.__knexQueryUid);

			if (startedAt === undefined) {
				return;
			}

			queryStartTimes.delete(query.__knexQueryUid);
			this.metrics.observeDbQuery({
				durationSeconds:
					Number(process.hrtime.bigint() - startedAt) / NANOSECONDS_IN_SECOND,
				operation: query.method ?? "raw",
				status,
			});
		};

		connection.on("query", (query: QueryData) => {
			queryStartTimes.set(query.__knexQueryUid, process.hrtime.bigint());
		});
		connection.on("query-response", (_response: unknown, query: QueryData) => {
			observe(query, "success");
		});
		connection.on("query-error", (_error: unknown, query: QueryData) => {
			observe(query, "error");
		});

		this.metrics.registerGauge({
			collect: () => {
				const pool = (connection.client as { pool?: ConnectionPool }).pool;

				return {
					free: pool?.numFree() ?? 0,
					pending: pool?.numPendingAcquires() ?? 0,
					used: pool?.numUsed() ?? 0,
				};
			},
			help: "Database connection pool: used, free and pending connections",
			labelName: "state",
			name: "db_pool_connections",
		});
	}

	private get environmentConfig(): Knex.Config {
		return this.environmentsConfig[this.appConfig.ENV.APP.ENVIRONMENT];
	}

	private get initialConfig(): Knex.Config {
		const sslConfig = this.appConfig.ENV.DB.SSL
			? { ssl: { rejectUnauthorized: false } }
			: {};

		return {
			client: this.appConfig.ENV.DB.DIALECT,
			connection: {
				connectionString: this.appConfig.ENV.DB.CONNECTION_STRING,
				...sslConfig,
			},
			debug: false,
			migrations: {
				directory: "src/db/migrations",
				tableName: DatabaseTableName.MIGRATIONS,
			},
			pool: {
				max: this.appConfig.ENV.DB.POOL_MAX,
				min: this.appConfig.ENV.DB.POOL_MIN,
			},
			...knexSnakeCaseMappers({ underscoreBetweenUppercaseLetters: true }),
		};
	}

	public async checkConnection(): ReturnType<Database["checkConnection"]> {
		try {
			await Model.knex().raw("select 1");

			return true;
		} catch {
			return false;
		}
	}

	public connect(): ReturnType<Database["connect"]> {
		this.logger.info("Establish DB connection...");

		const connection = knex.default(this.environmentConfig);
		this.initMetrics(connection);
		Model.knex(connection);
	}

	public async disconnect(): ReturnType<Database["disconnect"]> {
		await Model.knex().destroy();
	}

	public get environmentsConfig(): Database["environmentsConfig"] {
		return {
			[AppEnvironment.DEVELOPMENT]: this.initialConfig,
			[AppEnvironment.LOCAL]: this.initialConfig,
			[AppEnvironment.PRODUCTION]: this.initialConfig,
		};
	}
}

export { BaseDatabase };
