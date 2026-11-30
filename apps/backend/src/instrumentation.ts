/**
 * OpenTelemetry bootstrap. It must be loaded before the application code
 * (node --import ./src/instrumentation.ts src/index.ts) so that the
 * instrumented libraries (http, fastify, pg, knex, socket.io, undici)
 * are patched before they are imported.
 *
 * Configuration uses standard OpenTelemetry environment variables:
 * - OTEL_SDK_DISABLED=true – turn tracing off;
 * - OTEL_SERVICE_NAME – service name (default: trackmates-backend);
 * - OTEL_TRACES_EXPORTER – otlp (default, e.g. Jaeger) | console | none;
 * - OTEL_EXPORTER_OTLP_ENDPOINT – collector url (default: http://localhost:4318);
 * - OTEL_TRACES_SAMPLER / OTEL_TRACES_SAMPLER_ARG – sampling, e.g.
 *   parentbased_traceidratio + 0.1 to keep 10 % of traces under high load.
 */
import { config } from "dotenv";

config({ quiet: true });

const isTracingEnabled = process.env["OTEL_SDK_DISABLED"] !== "true";

if (isTracingEnabled) {
	// The ESM loader hook (import-in-the-middle) is not registered on purpose:
	// it breaks circular imports of the app. Instrumented libraries (http,
	// fastify, pg, knex, socket.io) are CommonJS and are patched via require.

	process.env["OTEL_SERVICE_NAME"] ??= "trackmates-backend";
	// Metrics and logs are collected separately (pino + Prometheus).
	process.env["OTEL_METRICS_EXPORTER"] ??= "none";
	process.env["OTEL_LOGS_EXPORTER"] ??= "none";

	const { NodeSDK } = await import("@opentelemetry/sdk-node");
	const { getNodeAutoInstrumentations } =
		await import("@opentelemetry/auto-instrumentations-node");
	const { FastifyOtelInstrumentation } = await import("@fastify/otel");
	const { resourceFromAttributes } = await import("@opentelemetry/resources");
	const { ATTR_SERVICE_VERSION } =
		await import("@opentelemetry/semantic-conventions");

	const IGNORED_INCOMING_PATHS = [
		"/health",
		"/metrics",
		"/uploads/",
		"/assets/",
	];

	const sdk = new NodeSDK({
		instrumentations: [
			getNodeAutoInstrumentations({
				// Too noisy and not useful for request analysis.
				"@opentelemetry/instrumentation-dns": { enabled: false },
				"@opentelemetry/instrumentation-fs": { enabled: false },
				"@opentelemetry/instrumentation-http": {
					ignoreIncomingRequestHook: (request) =>
						IGNORED_INCOMING_PATHS.some((path) =>
							(request.url ?? "").startsWith(path),
						),
				},
				// knex spans duplicate pg spans (one SQL query = two spans).
				"@opentelemetry/instrumentation-knex": { enabled: false },
				"@opentelemetry/instrumentation-net": { enabled: false },
				"@opentelemetry/instrumentation-pg": {
					// No root spans for queries outside requests (health check, cron).
					ignoreConnectSpans: true,
					requireParentSpan: true,
				},
				// Trace ids are added to logs by the logger itself (pino mixin).
				"@opentelemetry/instrumentation-pino": { enabled: false },
			}),
			new FastifyOtelInstrumentation({
				ignorePaths: ({ url }) =>
					IGNORED_INCOMING_PATHS.some((path) => url.startsWith(path)),
				registerOnInitialization: true,
			}),
		],
		resource: resourceFromAttributes({
			[ATTR_SERVICE_VERSION]: process.env["npm_package_version"] ?? "unknown",
			"deployment.environment.name": process.env["NODE_ENV"] ?? "unknown",
		}),
	});

	sdk.start();

	const shutdown = async (): Promise<void> => {
		await sdk.shutdown();
	};

	process.once("beforeExit", () => {
		void shutdown();
	});

	(globalThis as { __otelShutdown?: () => Promise<void> }).__otelShutdown =
		shutdown;
}
