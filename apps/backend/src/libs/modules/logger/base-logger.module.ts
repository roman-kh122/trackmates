import { trace } from "@opentelemetry/api";
import { config } from "dotenv";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
	type DestinationStream,
	type LevelWithSilent,
	type Logger as LibraryLogger,
	pino,
} from "pino";
import pretty from "pino-pretty";

import { type Logger } from "./libs/types/types.js";

const SERVICE_NAME = "trackmates-backend";

const LogFormat = {
	JSON: "json",
	PRETTY: "pretty",
} as const;

const getTraceContext = (): Record<string, string> => {
	const spanContext = trace.getActiveSpan()?.spanContext();

	if (!spanContext) {
		return {};
	}

	return {
		span_id: spanContext.spanId,
		trace_id: spanContext.traceId,
	};
};

const createDestination = (): DestinationStream => {
	const format =
		process.env["LOG_FORMAT"] ??
		(process.env["NODE_ENV"] === "local" ? LogFormat.PRETTY : LogFormat.JSON);

	const consoleStream =
		format === LogFormat.PRETTY
			? pretty({ ignore: "pid,hostname,service" })
			: pino.destination(1);

	const logFile = process.env["LOG_FILE"];

	if (!logFile) {
		return consoleStream;
	}

	const logFilePath = resolve(logFile);
	mkdirSync(dirname(logFilePath), { recursive: true });

	return pino.multistream([
		{ stream: consoleStream },
		{ stream: pino.destination({ dest: logFilePath, sync: false }) },
	]);
};

class BaseLogger implements Logger {
	private logger: LibraryLogger;

	public constructor() {
		config({ quiet: true });

		this.logger = pino(
			{
				base: { pid: process.pid, service: SERVICE_NAME },
				level: process.env["LOG_LEVEL"] ?? "info",
				mixin: getTraceContext,
				timestamp: pino.stdTimeFunctions.isoTime,
			},
			createDestination(),
		);

		this.logger.info("Logger is created…");
	}

	public debug(
		message: string,
		parameters: Record<string, unknown> = {},
	): ReturnType<Logger["debug"]> {
		this.logger.debug(parameters, message);
	}

	public error(
		message: string,
		parameters: Record<string, unknown> = {},
	): ReturnType<Logger["error"]> {
		this.logger.error(parameters, message);
	}

	public info(
		message: string,
		parameters: Record<string, unknown> = {},
	): ReturnType<Logger["info"]> {
		this.logger.info(parameters, message);
	}

	public warn(
		message: string,
		parameters: Record<string, unknown> = {},
	): ReturnType<Logger["warn"]> {
		this.logger.warn(parameters, message);
	}
}

export { BaseLogger };
