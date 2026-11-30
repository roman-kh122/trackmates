import { collectDefaultMetrics, Gauge, Histogram, Registry } from "prom-client";

const HTTP_DURATION_BUCKETS_SECONDS = [
	0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
];
const DB_DURATION_BUCKETS_SECONDS = [
	0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1,
];
const UNMATCHED_ROUTE = "unmatched";

type Constructor = {
	prefix: string;
	serviceName: string;
	version: string;
};

type HttpRequestObservation = {
	durationSeconds: number;
	method: string;
	route: string | undefined;
	statusCode: number;
};

/**
 * Prometheus metrics of the backend (exposed on GET /metrics):
 * - default Node.js process metrics: CPU, memory, heap, event loop lag, GC, handles;
 * - HTTP: request duration histogram (method, route, status code), requests in flight;
 * - database: query duration histogram (operation), connection pool usage;
 * - WebSocket: connected clients.
 */
class Metrics {
	private dbQueryDuration: Histogram<"operation" | "status">;
	private httpRequestDuration: Histogram<"method" | "route" | "status_code">;
	private httpRequestsInFlight: Gauge;
	private prefix: string;
	private readonly scrapeGauges: Gauge[] = [];

	public readonly registry: Registry;

	public constructor({ prefix, serviceName, version }: Constructor) {
		this.prefix = prefix;
		this.registry = new Registry();
		this.registry.setDefaultLabels({ service: serviceName });

		collectDefaultMetrics({ prefix, register: this.registry });

		const appInfo = new Gauge({
			help: "Application version info",
			labelNames: ["version", "node_version"],
			name: `${prefix}app_info`,
			registers: [this.registry],
		});
		appInfo.set({ node_version: process.version, version }, 1);

		this.httpRequestDuration = new Histogram({
			buckets: HTTP_DURATION_BUCKETS_SECONDS,
			help: "Duration of HTTP requests in seconds",
			labelNames: ["method", "route", "status_code"],
			name: `${prefix}http_request_duration_seconds`,
			registers: [this.registry],
		});

		this.httpRequestsInFlight = new Gauge({
			help: "Number of HTTP requests being processed",
			name: `${prefix}http_requests_in_flight`,
			registers: [this.registry],
		});

		this.dbQueryDuration = new Histogram({
			buckets: DB_DURATION_BUCKETS_SECONDS,
			help: "Duration of database queries in seconds",
			labelNames: ["operation", "status"],
			name: `${prefix}db_query_duration_seconds`,
			registers: [this.registry],
		});
	}

	public get contentType(): string {
		return this.registry.contentType;
	}

	public async getMetrics(): Promise<string> {
		return await this.registry.metrics();
	}

	public observeDbQuery({
		durationSeconds,
		operation,
		status,
	}: {
		durationSeconds: number;
		operation: string;
		status: "error" | "success";
	}): void {
		this.dbQueryDuration.observe({ operation, status }, durationSeconds);
	}

	public observeHttpRequest({
		durationSeconds,
		method,
		route,
		statusCode,
	}: HttpRequestObservation): void {
		this.httpRequestDuration.observe(
			{
				method,
				// Route pattern (/users/:id), not the raw url, keeps label cardinality low.
				route: route ?? UNMATCHED_ROUTE,
				status_code: String(statusCode),
			},
			durationSeconds,
		);
	}

	/**
	 * Registers a gauge whose value is read on every scrape.
	 */
	public registerGauge({
		collect,
		help,
		labelName,
		name,
	}: {
		collect: () => Record<string, number>;
		help: string;
		labelName: string;
		name: string;
	}): void {
		const gauge = new Gauge({
			collect(): void {
				for (const [label, value] of Object.entries(collect())) {
					this.set({ [labelName]: label }, value);
				}
			},
			help,
			labelNames: [labelName],
			name: `${this.prefix}${name}`,
			registers: [this.registry],
		});

		this.scrapeGauges.push(gauge);
	}

	public requestFinished(): void {
		this.httpRequestsInFlight.dec();
	}

	public requestStarted(): void {
		this.httpRequestsInFlight.inc();
	}
}

export { Metrics };
