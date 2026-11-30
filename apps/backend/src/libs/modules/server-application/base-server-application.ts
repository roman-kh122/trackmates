import fastifyStatic from "@fastify/static";
import swagger, { type StaticDocumentSpec } from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
	isSpanContextValid,
	SpanStatusCode,
	trace,
} from "@opentelemetry/api";
import Fastify, {
	type FastifyError,
	type FastifyInstance,
	type FastifyReply,
	type FastifyRequest,
	type RouteOptions,
} from "fastify";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { MAX_FILE_SIZE_IN_MB } from "~/libs/constants/constants.js";
import { ContentType, ServerErrorType } from "~/libs/enums/enums.js";
import { type ValidationError } from "~/libs/exceptions/exceptions.js";
import { getSizeInBytes } from "~/libs/helpers/helpers.js";
import { type Config } from "~/libs/modules/config/config.js";
import { type Database } from "~/libs/modules/database/database.js";
import { HTTPCode, HTTPError } from "~/libs/modules/http/http.js";
import { type Logger } from "~/libs/modules/logger/logger.js";
import { type Metrics } from "~/libs/modules/metrics/metrics.js";
import { type RuntimeMonitor } from "~/libs/modules/runtime-monitor/runtime-monitor.js";
import { type SocketService } from "~/libs/modules/socket/socket.js";
import { type Token, type TokenPayload } from "~/libs/modules/token/token.js";
import { authorization, fileUpload } from "~/libs/plugins/plugins.js";
import {
	type ServerCommonErrorResponse,
	type ServerValidationErrorResponse,
	type ValidationSchema,
} from "~/libs/types/types.js";
import { subscriptionService } from "~/modules/subscriptions/subscriptions.js";
import { type UserService } from "~/modules/users/users.js";

import { WHITE_ROUTES } from "./libs/constants/constants.js";
import { getRequestId } from "./libs/helpers/helpers.js";

const REQUEST_ID_HEADER = "x-request-id";
const TRACE_ID_HEADER = "x-trace-id";
const HEALTH_PATH = "/health";
const METRICS_PATH = "/metrics";
const NANOSECONDS_IN_SECOND = 1e9;
const QUIET_PATH_PREFIXES = [
	HEALTH_PATH,
	METRICS_PATH,
	"/uploads/",
	"/assets/",
	"/v1/documentation",
];
import {
	type ServerApplication,
	type ServerApplicationApi,
	type ServerApplicationRouteParameters,
} from "./libs/types/types.js";

type Constructor = {
	apis: ServerApplicationApi[];
	config: Config;
	database: Database;
	logger: Logger;
	metrics: Metrics;
	runtimeMonitor: RuntimeMonitor;
	services: {
		socketService: SocketService;
		userService: UserService;
	};
	title: string;
	token: Token<TokenPayload>;
};

class BaseServerApplication implements ServerApplication {
	private apis: ServerApplicationApi[];

	private app: FastifyInstance;

	private config: Config;

	private database: Database;

	private logger: Logger;

	private metrics: Metrics;

	private runtimeMonitor: RuntimeMonitor;

	private services: {
		socketService: SocketService;
		userService: UserService;
	};

	private title: string;

	private token: Token<TokenPayload>;

	public constructor({
		apis,
		config,
		database,
		logger,
		metrics,
		runtimeMonitor,
		services,
		title,
		token,
	}: Constructor) {
		this.title = title;
		this.token = token;
		this.config = config;
		this.logger = logger;
		this.database = database;
		this.apis = apis;
		this.services = services;
		this.metrics = metrics;
		this.runtimeMonitor = runtimeMonitor;

		this.app = Fastify({
			genReqId: (request) => getRequestId(request.headers[REQUEST_ID_HEADER]),
			routerOptions: {
				ignoreTrailingSlash: true,
			},
		});
	}

	private initCrons(): void {
		subscriptionService.initCrone();
	}

	private initErrorHandler(): void {
		this.app.setErrorHandler(
			(error: FastifyError | ValidationError, request, reply) => {
				const requestContext = {
					method: request.method,
					reqId: request.id,
					url: request.url,
				};

				if ("issues" in error) {
					const details = error.issues.map((issue) => ({
						message: issue.message,
						path: issue.path.map((segment) =>
							typeof segment === "symbol" ? segment.toString() : segment,
						),
					}));

					this.logger.warn("Validation error", { ...requestContext, details });

					const response: ServerValidationErrorResponse = {
						details,
						errorType: ServerErrorType.VALIDATION,
						message: error.message,
					};

					return reply.status(HTTPCode.UNPROCESSED_ENTITY).send(response);
				}

				if (
					error instanceof HTTPError &&
					error.status < HTTPCode.INTERNAL_SERVER_ERROR
				) {
					this.logger.warn(`HTTP error: ${error.message}`, {
						...requestContext,
						statusCode: error.status,
					});

					const response: ServerCommonErrorResponse = {
						errorType: ServerErrorType.COMMON,
						message: error.message,
					};

					return reply.status(error.status).send(response);
				}

				const activeSpan = trace.getActiveSpan();
				activeSpan?.recordException(error);
				activeSpan?.setStatus({
					code: SpanStatusCode.ERROR,
					message: error.message,
				});

				this.logger.error(`Unhandled error: ${error.message}`, {
					...requestContext,
					err: { name: error.name, stack: error.stack },
				});

				const response: ServerCommonErrorResponse = {
					errorType: ServerErrorType.COMMON,
					message: error.message,
				};

				return reply
					.status(
						error instanceof HTTPError
							? error.status
							: HTTPCode.INTERNAL_SERVER_ERROR,
					)
					.send(response);
			},
		);
	}

	private initMetrics(): void {
		this.metrics.registerGauge({
			collect: () => ({
				connected: this.services.socketService.getConnectionsCount(),
			}),
			help: "Connected WebSocket (Socket.IO) clients",
			labelName: "state",
			name: "websocket_clients",
		});

		this.app.get(METRICS_PATH, async (_request, reply) => {
			return await reply
				.header("content-type", this.metrics.contentType)
				.send(await this.metrics.getMetrics());
		});

		this.app.addHook("onRequest", async (request, reply) => {
			request.startedAt = process.hrtime.bigint();
			this.metrics.requestStarted();
			// "close" fires both when the response is sent and when the client
			// aborts the request (onResponse is not called in the latter case).
			reply.raw.once("close", () => {
				this.metrics.requestFinished();
			});
		});

		this.app.addHook("onResponse", async (request, reply) => {
			if (request.url.startsWith(METRICS_PATH)) {
				return;
			}

			this.metrics.observeHttpRequest({
				durationSeconds:
					Number(process.hrtime.bigint() - request.startedAt) /
					NANOSECONDS_IN_SECOND,
				method: request.method,
				route: request.routeOptions.url,
				statusCode: reply.statusCode,
			});
		});
	}

	private initHealthCheck(): void {
		this.app.get(HEALTH_PATH, async (_request, reply) => {
			const isDatabaseConnected = await this.database.checkConnection();

			return await reply
				.status(
					isDatabaseConnected ? HTTPCode.OK : HTTPCode.INTERNAL_SERVER_ERROR,
				)
				.send({
					database: isDatabaseConnected ? "up" : "down",
					runtime: this.runtimeMonitor.getStats(),
					status: isDatabaseConnected ? "ok" : "degraded",
				});
		});
	}

	private async initPlugins(): Promise<void> {
		await this.app.register(authorization, {
			services: {
				userService: this.services.userService,
			},
			token: this.token,
			whiteRoutes: WHITE_ROUTES,
		});
		await this.app.register(fileUpload, {
			allowedExtensions: [ContentType.JPEG, ContentType.PNG],
			fileSize: getSizeInBytes(MAX_FILE_SIZE_IN_MB),
		});
	}

	private async initServe(): Promise<void> {
		const staticPath = join(
			dirname(fileURLToPath(import.meta.url)),
			"../../../../public",
		);

		await this.app.register(fastifyStatic, {
			prefix: "/",
			root: staticPath,
		});

		const uploadsPath = resolve(this.config.ENV.FILES.UPLOADS_DIR);
		mkdirSync(uploadsPath, { recursive: true });

		await this.app.register(fastifyStatic, {
			decorateReply: false,
			prefix: "/uploads/",
			root: uploadsPath,
		});

		this.app.setNotFoundHandler(async (_request, response) => {
			await response.sendFile("index.html", staticPath);
		});
	}

	private initRequestLogging(): void {
		this.app.addHook(
			"onSend",
			async (request: FastifyRequest, reply: FastifyReply, payload) => {
				void reply.header(REQUEST_ID_HEADER, request.id);

				const activeSpan = trace.getActiveSpan();

				if (activeSpan && isSpanContextValid(activeSpan.spanContext())) {
					void reply.header(TRACE_ID_HEADER, activeSpan.spanContext().traceId);
					activeSpan.setAttribute("http.request_id", request.id);

					if (request.user) {
						activeSpan.setAttribute("enduser.id", String(request.user.id));
					}
				}

				return payload;
			},
		);

		this.app.addHook(
			"onResponse",
			async (request: FastifyRequest, reply: FastifyReply) => {
				const isQuiet = QUIET_PATH_PREFIXES.some((prefix) =>
					request.url.startsWith(prefix),
				);
				const parameters = {
					durationMs: Number(reply.elapsedTime.toFixed(2)),
					method: request.method,
					reqId: request.id,
					route: request.routeOptions.url,
					statusCode: reply.statusCode,
					url: request.url,
					userId: request.user?.id,
				};

				if (reply.statusCode >= HTTPCode.INTERNAL_SERVER_ERROR) {
					this.logger.error("Request completed", parameters);
				} else if (isQuiet) {
					this.logger.debug("Request completed", parameters);
				} else {
					this.logger.info("Request completed", parameters);
				}
			},
		);
	}

	private initSocket(): void {
		const { socketService } = this.services;
		socketService.initialize(this.app.server);
	}

	private initValidationCompiler(): void {
		this.app.setValidatorCompiler<ValidationSchema>(({ schema }) => {
			return <T, R = ReturnType<ValidationSchema["parse"]>>(data: T): R => {
				return schema.parse(data) as R;
			};
		});
	}

	public addRoute(parameters: ServerApplicationRouteParameters): void {
		const { handler, method, path, preHandlers = [], validation } = parameters;
		const routeParameters: RouteOptions = {
			handler,
			method,
			schema: {
				...(validation?.body && { body: validation.body }),
				...(validation?.params && { params: validation.params }),
				...(validation?.query && { querystring: validation.query }),
			},
			url: path,
		};

		routeParameters.preHandler = preHandlers;

		this.app.route(routeParameters);
		this.logger.debug(`Route: ${method} ${path} is registered`);
	}

	public addRoutes(parameters: ServerApplicationRouteParameters[]): void {
		for (let parameter of parameters) {
			this.addRoute(parameter);
		}
	}

	public async init(): Promise<void> {
		this.logger.info("Application initialization…");

		this.initRequestLogging();

		this.initMetrics();

		this.initHealthCheck();

		await this.initServe();

		await this.initMiddlewares();

		this.initValidationCompiler();

		this.initErrorHandler();

		await this.initPlugins();

		this.initRoutes();

		this.initSocket();

		this.initCrons();

		this.database.connect();

		this.runtimeMonitor.start();

		try {
			await this.app.listen({
				host: this.config.ENV.APP.HOST,
				port: this.config.ENV.APP.PORT,
			});

			this.logger.info(
				`Application is listening on PORT – ${this.config.ENV.APP.PORT.toString()}, on ENVIRONMENT – ${
					this.config.ENV.APP.ENVIRONMENT as string
				}.`,
			);
		} catch (error) {
			if (error instanceof Error) {
				this.logger.error(error.message, {
					cause: error.cause,
					stack: error.stack,
				});
			}

			throw error;
		}
	}

	public async close(): Promise<void> {
		this.logger.info("Application shutdown…");

		await this.app.close();
		await this.database.disconnect();
		this.runtimeMonitor.stop();
	}

	public async initMiddlewares(): Promise<void> {
		await Promise.all(
			this.apis.map(async (api) => {
				this.logger.info(
					`Generate swagger documentation for API ${api.version}`,
				);

				await this.app.register(swagger, {
					mode: "static",
					specification: {
						document: api.generateDoc(
							this.title,
						) as StaticDocumentSpec["document"],
					},
				});

				await this.app.register(swaggerUi, {
					routePrefix: `${api.version}/documentation`,
				});
			}),
		);
	}

	public initRoutes(): void {
		const routers = this.apis.flatMap((api) => api.routes);

		this.addRoutes(routers);
	}
}

export { BaseServerApplication };
