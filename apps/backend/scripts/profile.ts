/**
 * Profiles the built backend under load (Lab 1, task 4).
 *
 * 1. starts `node --cpu-prof | --heap-prof build/src/index.js` (optionally with tracing);
 * 2. runs the load test (scripts/load-test.ts) against it;
 * 3. stops the backend gracefully (IPC "shutdown" message, works on Windows too),
 *    so V8 writes the profile;
 * 4. writes a summary (top functions / packages) next to the profile.
 *
 * Usage (from apps/backend, after `npm run build`):
 *   npm run profile -- --mode cpu --scenarios activities --label cpu-activities
 *
 * Options:
 *   --mode cpu|heap        profiler (default: cpu)
 *   --tracing              load OpenTelemetry instrumentation (default: off)
 *   --scenarios <a,b>      load test scenarios (default: all)
 *   --duration <seconds>   duration of every scenario (default: 15)
 *   --port <port>          port for the profiled backend (default: 3101)
 *   --label <name>         name of the output files
 *   --output <dir>         output dir (default: ../../docs/lab1/profiles)
 *
 * Open .cpuprofile in Chrome DevTools (Performance → Load profile) or https://www.speedscope.app,
 * .heapprofile in Chrome DevTools (Memory → Load).
 */
import { type ChildProcess, fork, spawn } from "node:child_process";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { analyzeProfile } from "./analyze-profile.js";
import { getSafeLabel, resolveSafePath } from "./libs/cli-arguments.js";

const { values: options } = parseArgs({
	options: {
		duration: { default: "15", type: "string" },
		label: { type: "string" },
		mode: { default: "cpu", type: "string" },
		output: { default: "../../docs/lab1/profiles", type: "string" },
		port: { default: "3101", type: "string" },
		scenarios: { type: "string" },
		tracing: { default: false, type: "boolean" },
	},
});

const mode = options.mode === "heap" ? "heap" : "cpu";
const label = getSafeLabel(
	options.label ??
		`${mode}-${options.tracing ? "tracing" : "plain"}-${Date.now().toString()}`,
);
const outputDirectory = resolveSafePath(options.output);
const port = String(Number.parseInt(options.port, 10));
// tsx CLI is started with the current Node.js binary (no lookup of "npx" in PATH).
const TSX_CLI = fileURLToPath(import.meta.resolve("tsx/cli"));
const temporaryDirectory = join(outputDirectory, `.tmp-${label}`);
const extension = mode === "cpu" ? ".cpuprofile" : ".heapprofile";

const HEALTH_POLL_INTERVAL_MS = 500;
const MAX_HEALTH_ATTEMPTS = 240;

const waitForServer = async (): Promise<void> => {
	for (let attempt = 0; attempt < MAX_HEALTH_ATTEMPTS; attempt++) {
		try {
			const response = await fetch(`http://localhost:${port}/health`);

			if (response.ok) {
				return;
			}
		} catch {
			// not ready yet
		}

		await new Promise((resolvePromise) =>
			setTimeout(resolvePromise, HEALTH_POLL_INTERVAL_MS),
		);
	}

	throw new Error("Backend did not start");
};

const waitForExit = (child: ChildProcess): Promise<null | number> =>
	new Promise((resolvePromise) => {
		child.once("exit", (code) => {
			resolvePromise(code);
		});
	});

const runLoadTest = async (): Promise<void> => {
	const loadTest = spawn(
		process.execPath,
		[
			TSX_CLI,
			"scripts/load-test.ts",
			"--url",
			`http://localhost:${port}`,
			"--label",
			`${label}-load`,
			"--output",
			outputDirectory,
			"--duration",
			options.duration,
			"--users",
			"5",
			...(options.scenarios ? ["--scenarios", options.scenarios] : []),
		],
		{ stdio: "inherit" },
	);

	const code = await waitForExit(loadTest);

	if (code !== 0) {
		throw new Error(`Load test failed with code ${String(code)}`);
	}
};

const main = async (): Promise<void> => {
	await mkdir(temporaryDirectory, { recursive: true });

	const profilerArguments =
		mode === "cpu"
			? ["--cpu-prof", `--cpu-prof-dir=${temporaryDirectory}`]
			: ["--heap-prof", `--heap-prof-dir=${temporaryDirectory}`];

	const server = fork("build/src/index.js", [], {
		env: {
			...process.env,
			LOG_FORMAT: "json",
			LOG_LEVEL: "warn",
			PORT: port,
		},
		execArgv: [
			...profilerArguments,
			...(options.tracing
				? ["--import", "./build/src/instrumentation.js"]
				: []),
		],
		stdio: ["ignore", "ignore", "inherit", "ipc"],
	});
	const serverExit = waitForExit(server);
	const startedAt = performance.now();
	let startupMs = 0;

	try {
		await waitForServer();
		startupMs = Math.round(performance.now() - startedAt);
		console.log(`Backend started in ${String(startupMs)} ms`);
		await runLoadTest();
	} finally {
		server.send("shutdown");
		await serverExit;
	}

	const profileFile = (await readdir(temporaryDirectory)).find((file) =>
		file.endsWith(extension),
	);

	if (!profileFile) {
		throw new Error("Profile was not written");
	}

	const profilePath = join(outputDirectory, `${label}${extension}`);
	await rename(join(temporaryDirectory, profileFile), profilePath);
	await rm(temporaryDirectory, { force: true, recursive: true });

	const summary = `Backend startup time: ${String(startupMs)} ms

${await analyzeProfile(profilePath, 25, mode === "cpu" ? startupMs : 0)}`;
	await writeFile(join(outputDirectory, `${label}-summary.md`), summary);

	console.log(summary);
	console.log(`Profile saved to ${profilePath}`);
};

await main();
