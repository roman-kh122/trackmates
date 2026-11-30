/**
 * Load test for TrackMates backend (Lab 1: baseline performance analysis).
 *
 * Usage (backend must be running):
 *   npm run load-test -w apps/backend -- --url http://localhost:3001 --label baseline
 *
 * Options:
 *   --url <url>            backend url (default: http://localhost:3001)
 *   --label <name>         name of the result files (default: run-<timestamp>)
 *   --duration <seconds>   duration of every scenario (default: 15)
 *   --connections <n>      concurrent connections (default: 10)
 *   --users <n>            number of seeded test users (default: 30)
 *   --scenarios <a,b,...>  run only selected scenarios
 *   --output <dir>         output dir (default: ../../docs/lab1/results)
 *
 * Test users have emails loadtest.user<N>@trackmates.test and the password
 * from LOAD_TEST_PASSWORD (default below). They are created on the first run.
 */
import autocannon from "autocannon";
import { mkdir, readdir, stat, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import {
	getLocalUrl,
	getSafeLabel,
	resolveSafePath,
} from "./libs/cli-arguments.js";

type RuntimeSample = {
	cpu: { totalPercent: number };
	eventLoop: { delayP99Ms: number; utilization: number };
	gc: { count: number; totalPauseMs: number };
	memory: { heapUsedMb: number; rssMb: number };
};

type Scenario = {
	body?: Buffer | string;
	description: string;
	headers?: Record<string, string>;
	method: "GET" | "PATCH" | "POST";
	name: string;
	path: string;
	type: "cpu" | "db" | "framework" | "io";
};

type ScenarioResult = {
	description: string;
	errors: number;
	latencyMs: {
		average: number;
		max: number;
		p50: number;
		p90: number;
		p99: number;
	};
	name: string;
	non2xx: number;
	requests: number;
	requestsPerSecond: number;
	runtime: {
		cpuPercentAvg: number;
		cpuPercentMax: number;
		eventLoopDelayP99MsMax: number;
		eventLoopUtilizationAvg: number;
		gcCount: number;
		gcPauseMs: number;
		heapUsedMbMax: number;
		rssMbMax: number;
	};
	throughputKbPerSecond: number;
	type: Scenario["type"];
};

const DEFAULT_PASSWORD = "LoadTest123!";
const TEST_EMAIL_DOMAIN = "trackmates.test";
const SAMPLE_INTERVAL_MS = 1000;
const AVATAR_SIZE_BYTES = 16 * 1024;
const MULTIPART_BOUNDARY = "----trackmatesLoadTestBoundary";
const HTTP_OK = 200;
const HTTP_MULTIPLE_CHOICES = 300;
const PRECISION = 2;
const BYTES_IN_KB = 1024;

const { values: options } = parseArgs({
	options: {
		connections: { default: "10", type: "string" },
		duration: { default: "15", type: "string" },
		label: { default: `run-${Date.now().toString()}`, type: "string" },
		output: { default: "../../docs/lab1/results", type: "string" },
		scenarios: { type: "string" },
		url: { default: "http://localhost:3001", type: "string" },
		users: { default: "30", type: "string" },
	},
});

const baseUrl = getLocalUrl(options.url);
const label = getSafeLabel(options.label);
const outputDirectory = resolveSafePath(options.output);
const password = process.env["LOAD_TEST_PASSWORD"] ?? DEFAULT_PASSWORD;
const usersCount = Number(options.users);

const round = (value: number): number => Number(value.toFixed(PRECISION));

const average = (values: number[]): number =>
	values.length === 0
		? 0
		: round(values.reduce((sum, value) => sum + value, 0) / values.length);

const maximum = (values: number[]): number =>
	values.length === 0 ? 0 : round(Math.max(...values));

const sleep = (ms: number): Promise<void> =>
	new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

const request = async <T>(
	path: string,
	init: RequestInit = {},
): Promise<{ body: T; status: number }> => {
	const response = await fetch(`${baseUrl}${path}`, {
		...init,
		headers: { "content-type": "application/json", ...init.headers },
	});
	const text = await response.text();

	return {
		body: (text ? JSON.parse(text) : null) as T,
		status: response.status,
	};
};

const waitForServer = async (): Promise<void> => {
	for (let attempt = 0; attempt < 60; attempt++) {
		try {
			const { status } = await request("/health");

			if (status === HTTP_OK) {
				return;
			}
		} catch {
			// server is not ready yet
		}

		await sleep(SAMPLE_INTERVAL_MS);
	}

	throw new Error(`Backend is not available at ${baseUrl}`);
};

const getUserToken = async (
	index: number,
): Promise<{ id: number; token: string }> => {
	const email = `loadtest.user${index.toString()}@${TEST_EMAIL_DOMAIN}`;
	const credentials = JSON.stringify({ email, password });

	type AuthResponse = { token: string; user: { id: number } };

	const signIn = await request<AuthResponse>("/api/v1/auth/sign-in", {
		body: credentials,
		method: "POST",
	});

	if (signIn.status === HTTP_OK) {
		return { id: signIn.body.user.id, token: signIn.body.token };
	}

	const signUp = await request<AuthResponse>("/api/v1/auth/sign-up", {
		body: JSON.stringify({
			email,
			firstName: "Load",
			lastName: "Tester",
			password,
		}),
		method: "POST",
	});

	if (signUp.status < HTTP_OK || signUp.status >= HTTP_MULTIPLE_CHOICES) {
		throw new Error(
			`Cannot create test user ${email}: ${JSON.stringify(signUp.body)}`,
		);
	}

	return { id: signUp.body.user.id, token: signUp.body.token };
};

const seedUsers = async (): Promise<{ id: number; token: string }[]> => {
	const users: { id: number; token: string }[] = [];

	for (let index = 0; index < usersCount; index++) {
		users.push(await getUserToken(index));
	}

	const [mainUser, ...otherUsers] = users;

	if (!mainUser) {
		throw new Error("At least one test user is required");
	}

	// Main user follows everybody and everybody follows the main user,
	// so that friends/activities endpoints return real data.
	for (const user of otherUsers) {
		await request("/api/v1/friends/follow", {
			body: JSON.stringify({ id: user.id }),
			headers: { authorization: `Bearer ${mainUser.token}` },
			method: "POST",
		});
		await request("/api/v1/friends/follow", {
			body: JSON.stringify({ id: mainUser.id }),
			headers: { authorization: `Bearer ${user.token}` },
			method: "POST",
		});
	}

	return users;
};

const createMultipartBody = (): Buffer => {
	const fileContent = Buffer.alloc(AVATAR_SIZE_BYTES, 1);

	return Buffer.concat([
		Buffer.from(
			`--${MULTIPART_BOUNDARY}\r\n` +
				'Content-Disposition: form-data; name="file"; filename="avatar.png"\r\n' +
				"Content-Type: image/png\r\n\r\n",
		),
		fileContent,
		Buffer.from(`\r\n--${MULTIPART_BOUNDARY}--\r\n`),
	]);
};

const getScenarios = (user: { id: number; token: string }): Scenario[] => {
	const authorization = { authorization: `Bearer ${user.token}` };

	return [
		{
			description: "Health check (framework overhead + `select 1`)",
			method: "GET",
			name: "health",
			path: "/health",
			type: "framework",
		},
		{
			description: "JWT verification + user lookup",
			headers: authorization,
			method: "GET",
			name: "authenticated-user",
			path: "/api/v1/auth/authenticated-user",
			type: "db",
		},
		{
			description: "Activities feed (joins, pagination)",
			headers: authorization,
			method: "GET",
			name: "activities",
			path: "/api/v1/activities?page=1&count=10",
			type: "db",
		},
		{
			description: "Followings list (joins, pagination)",
			headers: authorization,
			method: "GET",
			name: "followings",
			path: "/api/v1/friends/followings?page=1&count=10",
			type: "db",
		},
		{
			description: "Potential followings (filtering over all users)",
			headers: authorization,
			method: "GET",
			name: "potential-followings",
			path: "/api/v1/friends/potential-followings?page=1&count=10",
			type: "db",
		},
		{
			description: "User courses with search",
			headers: authorization,
			method: "GET",
			name: "user-courses",
			path: `/api/v1/user-courses/${user.id.toString()}?page=1&count=10&search=`,
			type: "db",
		},
		{
			body: JSON.stringify({
				email: `loadtest.user0@${TEST_EMAIL_DOMAIN}`,
				password,
			}),
			description: "Sign in (bcrypt password hashing, CPU bound)",
			headers: { "content-type": "application/json" },
			method: "POST",
			name: "sign-in",
			path: "/api/v1/auth/sign-in",
			type: "cpu",
		},
		{
			body: createMultipartBody(),
			description: `Avatar upload (multipart ${(AVATAR_SIZE_BYTES / BYTES_IN_KB).toString()} KB, disk write + DB)`,
			headers: {
				...authorization,
				"content-type": `multipart/form-data; boundary=${MULTIPART_BOUNDARY}`,
			},
			method: "POST",
			name: "upload-avatar",
			path: "/api/v1/files/upload-avatar",
			type: "io",
		},
	];
};

const startSampling = (): { stop: () => Promise<RuntimeSample[]> } => {
	const samples: RuntimeSample[] = [];
	let isRunning = true;

	const loop = (async (): Promise<void> => {
		while (isRunning) {
			await sleep(SAMPLE_INTERVAL_MS);

			try {
				const { body } = await request<{ runtime: RuntimeSample }>("/health");
				samples.push(body.runtime);
			} catch {
				// ignore failed samples
			}
		}
	})();

	return {
		stop: async (): Promise<RuntimeSample[]> => {
			isRunning = false;
			await loop;

			return samples;
		},
	};
};

const cleanupUploadedFiles = async (startedAt: number): Promise<number> => {
	const uploadsDirectory = resolve(process.env["UPLOADS_DIR"] ?? "uploads");
	let removed = 0;

	for (const fileName of await readdir(uploadsDirectory).catch(() => [])) {
		const filePath = join(uploadsDirectory, fileName);
		const fileStat = await stat(filePath);

		if (fileStat.size === AVATAR_SIZE_BYTES && fileStat.mtimeMs >= startedAt) {
			await unlink(filePath);
			removed++;
		}
	}

	return removed;
};

const runScenario = async (scenario: Scenario): Promise<ScenarioResult> => {
	const sampling = startSampling();

	const result = await autocannon({
		connections: Number(options.connections),
		duration: Number(options.duration),
		method: scenario.method,
		url: `${baseUrl}${scenario.path}`,
		...(scenario.headers && { headers: scenario.headers }),
		...(scenario.body && { body: scenario.body }),
	});

	const samples = await sampling.stop();

	return {
		description: scenario.description,
		errors: result.errors + result.timeouts,
		latencyMs: {
			average: round(result.latency.average),
			max: round(result.latency.max),
			p50: round(result.latency.p50),
			p90: round(result.latency.p90),
			p99: round(result.latency.p99),
		},
		name: scenario.name,
		non2xx: result.non2xx,
		requests: result.requests.total,
		requestsPerSecond: round(result.requests.average),
		runtime: {
			cpuPercentAvg: average(samples.map((sample) => sample.cpu.totalPercent)),
			cpuPercentMax: maximum(samples.map((sample) => sample.cpu.totalPercent)),
			eventLoopDelayP99MsMax: maximum(
				samples.map((sample) => sample.eventLoop.delayP99Ms),
			),
			eventLoopUtilizationAvg: average(
				samples.map((sample) => sample.eventLoop.utilization),
			),
			gcCount: samples.reduce((sum, sample) => sum + sample.gc.count, 0),
			gcPauseMs: round(
				samples.reduce((sum, sample) => sum + sample.gc.totalPauseMs, 0),
			),
			heapUsedMbMax: maximum(samples.map((sample) => sample.memory.heapUsedMb)),
			rssMbMax: maximum(samples.map((sample) => sample.memory.rssMb)),
		},
		throughputKbPerSecond: round(result.throughput.average / BYTES_IN_KB),
		type: scenario.type,
	};
};

const toMarkdown = (
	results: ScenarioResult[],
	meta: Record<string, number | string>,
): string => {
	const header = [
		`# Load test: ${label}`,
		"",
		...Object.entries(meta).map(
			([key, value]) => `- **${key}**: ${String(value)}`,
		),
		"",
		"## Throughput and latency",
		"",
		"| Scenario | Type | Req/s | Latency avg, ms | p50 | p90 | p99 | max | Requests | Non-2xx | Errors |",
		"|---|---|---|---|---|---|---|---|---|---|---|",
		...results.map(
			(result) =>
				`| ${result.name} | ${result.type} | ${String(result.requestsPerSecond)} | ${String(result.latencyMs.average)} | ${String(result.latencyMs.p50)} | ${String(result.latencyMs.p90)} | ${String(result.latencyMs.p99)} | ${String(result.latencyMs.max)} | ${String(result.requests)} | ${String(result.non2xx)} | ${String(result.errors)} |`,
		),
		"",
		"## Resource usage of the backend process during the scenario",
		"",
		"| Scenario | CPU avg, % | CPU max, % | RSS max, MB | Heap used max, MB | Event loop delay p99 max, ms | ELU avg | GC count | GC pause total, ms |",
		"|---|---|---|---|---|---|---|---|---|",
		...results.map(
			({ name, runtime }) =>
				`| ${name} | ${String(runtime.cpuPercentAvg)} | ${String(runtime.cpuPercentMax)} | ${String(runtime.rssMbMax)} | ${String(runtime.heapUsedMbMax)} | ${String(runtime.eventLoopDelayP99MsMax)} | ${String(runtime.eventLoopUtilizationAvg)} | ${String(runtime.gcCount)} | ${String(runtime.gcPauseMs)} |`,
		),
		"",
		"Scenario descriptions:",
		"",
		...results.map((result) => `- **${result.name}** — ${result.description}`),
		"",
	];

	return header.join("\n");
};

const main = async (): Promise<void> => {
	console.log(`Waiting for ${baseUrl}…`);
	await waitForServer();

	console.log(`Preparing ${usersCount.toString()} test users…`);
	const [mainUser] = await seedUsers();

	if (!mainUser) {
		throw new Error("No test user");
	}

	const selectedScenarios = options.scenarios?.split(",");
	const scenarios = getScenarios(mainUser).filter(
		(scenario) =>
			!selectedScenarios || selectedScenarios.includes(scenario.name),
	);

	const { body: health } = await request<{ runtime: RuntimeSample }>("/health");
	const results: ScenarioResult[] = [];

	for (const scenario of scenarios) {
		console.log(`Running "${scenario.name}"…`);
		const startedAt = Date.now();
		const result = await runScenario(scenario);
		results.push(result);
		console.log(
			`  ${String(result.requestsPerSecond)} req/s, p99 ${String(result.latencyMs.p99)} ms, CPU avg ${String(result.runtime.cpuPercentAvg)} %, RSS max ${String(result.runtime.rssMbMax)} MB`,
		);

		if (scenario.type === "io") {
			const removed = await cleanupUploadedFiles(startedAt);
			console.log(`  removed ${String(removed)} uploaded test files`);
		}
	}

	const meta = {
		connections: options.connections,
		date: new Date().toISOString(),
		durationPerScenarioSeconds: options.duration,
		node: process.version,
		rssBeforeMb: health.runtime.memory.rssMb,
		target: baseUrl,
		testUsers: usersCount,
	};

	await mkdir(outputDirectory, { recursive: true });
	await writeFile(
		join(outputDirectory, `${label}.json`),
		JSON.stringify({ meta, results }, null, 2),
	);
	await writeFile(
		join(outputDirectory, `${label}.md`),
		toMarkdown(results, meta),
	);

	console.log(`Results saved to ${join(outputDirectory, label)}.{json,md}`);
};

await main();
