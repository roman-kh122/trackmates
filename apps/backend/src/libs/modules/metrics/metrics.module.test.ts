import { describe, expect, it } from "vitest";

import { Metrics } from "./metrics.module.js";

const createMetrics = (): Metrics =>
	new Metrics({
		prefix: "test_",
		serviceName: "test-service",
		version: "1.0.0",
	});

describe("Metrics", () => {
	it("exposes default process metrics and app info in Prometheus format", async () => {
		const output = await createMetrics().getMetrics();

		expect(output).toContain("test_process_cpu_seconds_total");
		expect(output).toContain("test_nodejs_eventloop_lag_seconds");
		expect(output).toMatch(/test_app_info{[^}]*version="1.0.0"/);
		expect(output).toContain('service="test-service"');
	});

	it("records HTTP request duration by route pattern", async () => {
		const metrics = createMetrics();

		metrics.observeHttpRequest({
			durationSeconds: 0.02,
			method: "GET",
			route: "/api/v1/users/:id",
			statusCode: 200,
		});
		metrics.observeHttpRequest({
			durationSeconds: 0.5,
			method: "GET",
			route: undefined,
			statusCode: 404,
		});

		const output = await metrics.getMetrics();

		expect(output).toMatch(
			/test_http_request_duration_seconds_count\{[^}]*method="GET",route="\/api\/v1\/users\/:id",status_code="200"\} 1/,
		);
		expect(output).toMatch(/route="unmatched",status_code="404"\} 1/);
	});

	it("tracks requests in flight", async () => {
		const metrics = createMetrics();

		metrics.requestStarted();
		metrics.requestStarted();
		metrics.requestFinished();

		expect(await metrics.getMetrics()).toMatch(
			/test_http_requests_in_flight\{[^}]*\} 1/,
		);
	});

	it("reads custom gauges on every scrape", async () => {
		const metrics = createMetrics();
		let used = 1;

		metrics.registerGauge({
			collect: () => ({ used }),
			help: "Pool",
			labelName: "state",
			name: "pool_connections",
		});

		expect(await metrics.getMetrics()).toMatch(
			/test_pool_connections\{state="used"[^}]*\} 1/,
		);

		used = 5;

		expect(await metrics.getMetrics()).toMatch(
			/test_pool_connections\{state="used"[^}]*\} 5/,
		);
	});

	it("records database query duration by operation", async () => {
		const metrics = createMetrics();

		metrics.observeDbQuery({
			durationSeconds: 0.003,
			operation: "select",
			status: "success",
		});

		expect(await metrics.getMetrics()).toMatch(
			/test_db_query_duration_seconds_count\{[^}]*operation="select",status="success"\} 1/,
		);
	});
});
