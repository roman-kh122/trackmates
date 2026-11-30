/**
 * Summarizes a V8 profile produced by `node --cpu-prof` (.cpuprofile)
 * or `node --heap-prof` (.heapprofile).
 *
 * Usage: tsx scripts/analyze-profile.ts <file> [--top 25] [--skip-ms 0] [--output summary.md]
 *
 * --skip-ms drops the first N ms of a CPU profile (application startup).
 *
 * CPU profile: self time by function and by package (which library the time is spent in).
 * Heap profile: sampled allocated bytes by function and by package.
 */
import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { resolveSafePath } from "./libs/cli-arguments.js";

const PROFILE_EXTENSIONS = [".cpuprofile", ".heapprofile"];

type CallFrame = {
	functionName: string;
	lineNumber: number;
	url: string;
};

type CpuProfile = {
	endTime: number;
	nodes: { callFrame: CallFrame; id: number }[];
	samples: number[];
	startTime: number;
	timeDeltas: number[];
};

type HeapNode = {
	callFrame: CallFrame;
	children: HeapNode[];
	selfSize: number;
};

type HeapProfile = { head: HeapNode };

type Row = { name: string; share: number; value: number };

const MICROSECONDS_IN_MILLISECOND = 1000;
const BYTES_IN_MEGABYTE = 1024 * 1024;
const PERCENT = 100;
const PRECISION = 2;

const round = (value: number): number => Number(value.toFixed(PRECISION));

const getPackage = (url: string, functionName: string): string => {
	if (!url) {
		// (garbage collector), (idle), (program), (root) and native code
		return functionName.startsWith("(") ? functionName : "(native)";
	}

	const normalizedUrl = decodeURIComponent(url).replaceAll("\\", "/");
	const nodeModulesMatch = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(
		normalizedUrl,
	);

	if (nodeModulesMatch?.[1]) {
		return nodeModulesMatch[1];
	}

	if (normalizedUrl.startsWith("node:")) {
		return "node (core)";
	}

	if (normalizedUrl.includes("/packages/shared/")) {
		return "@trackmates/shared";
	}

	if (normalizedUrl.includes("/apps/backend/")) {
		return "app (backend code)";
	}

	return normalizedUrl;
};

const getFunctionName = ({
	functionName,
	lineNumber,
	url,
}: CallFrame): string => {
	const file = url ? decodeURIComponent(url).replaceAll("\\", "/") : "";
	const shortFile = file.split("/node_modules/").at(-1) ?? file;
	const location = shortFile
		? ` ${shortFile.split("/").slice(-3).join("/")}:${String(lineNumber + 1)}`
		: "";

	return `${functionName || "(anonymous)"}${location}`;
};

const toRows = (totals: Map<string, number>, total: number): Row[] =>
	[...totals.entries()]
		.map(([name, value]) => ({
			name,
			share: round((value / total) * PERCENT),
			value,
		}))
		.sort((first, second) => second.value - first.value);

const add = (totals: Map<string, number>, key: string, value: number): void => {
	totals.set(key, (totals.get(key) ?? 0) + value);
};

const table = (
	rows: Row[],
	unit: string,
	format: (value: number) => number,
): string =>
	[
		`| # | Name | ${unit} | % |`,
		"|---|---|---|---|",
		...rows.map(
			(row, index) =>
				`| ${String(index + 1)} | \`${row.name.replaceAll("|", String.raw`\|`)}\` | ${String(format(row.value))} | ${String(row.share)} |`,
		),
	].join("\n");

const analyzeCpuProfile = (
	profile: CpuProfile,
	top: number,
	skipMs: number,
): string => {
	const nodesById = new Map(profile.nodes.map((node) => [node.id, node]));
	const byFunction = new Map<string, number>();
	const byPackage = new Map<string, number>();
	let total = 0;
	let elapsed = 0;

	for (const [index, sampleId] of profile.samples.entries()) {
		const node = nodesById.get(sampleId);
		const delta = profile.timeDeltas[index] ?? 0;
		elapsed += delta;

		if (!node || elapsed < skipMs * MICROSECONDS_IN_MILLISECOND) {
			continue;
		}

		total += delta;
		add(byFunction, getFunctionName(node.callFrame), delta);
		add(
			byPackage,
			getPackage(node.callFrame.url, node.callFrame.functionName),
			delta,
		);
	}

	const toMs = (value: number): number =>
		round(value / MICROSECONDS_IN_MILLISECOND);

	return [
		`Profile duration: ${String(toMs(profile.endTime - profile.startTime))} ms, analyzed: ${String(toMs(total))} ms (first ${String(skipMs)} ms of startup skipped), samples: ${String(profile.samples.length)}`,
		"",
		"### Self CPU time by package",
		"",
		table(toRows(byPackage, total).slice(0, top), "Self time, ms", toMs),
		"",
		"### Self CPU time by function",
		"",
		table(toRows(byFunction, total).slice(0, top), "Self time, ms", toMs),
	].join("\n");
};

const analyzeHeapProfile = (profile: HeapProfile, top: number): string => {
	const byFunction = new Map<string, number>();
	const byPackage = new Map<string, number>();
	let total = 0;

	const visit = (node: HeapNode): void => {
		if (node.selfSize > 0) {
			total += node.selfSize;
			add(byFunction, getFunctionName(node.callFrame), node.selfSize);
			add(
				byPackage,
				getPackage(node.callFrame.url, node.callFrame.functionName),
				node.selfSize,
			);
		}

		for (const child of node.children) {
			visit(child);
		}
	};

	visit(profile.head);

	const toMb = (value: number): number => round(value / BYTES_IN_MEGABYTE);

	return [
		`Sampled allocations still alive at the end of profiling: ${String(toMb(total))} MB`,
		"",
		"### Allocations by package",
		"",
		table(toRows(byPackage, total).slice(0, top), "MB", toMb),
		"",
		"### Allocations by function",
		"",
		table(toRows(byFunction, total).slice(0, top), "MB", toMb),
	].join("\n");
};

const analyzeProfile = async (
	file: string,
	top: number,
	skipMs = 0,
): Promise<string> => {
	const content = JSON.parse(await readFile(file, "utf8")) as
		CpuProfile | HeapProfile;

	const body =
		"head" in content
			? analyzeHeapProfile(content, top)
			: analyzeCpuProfile(content, top, skipMs);

	return `## ${basename(file)}\n\n${body}\n`;
};

const main = async (): Promise<void> => {
	const { positionals, values: options } = parseArgs({
		allowPositionals: true,
		options: {
			output: { type: "string" },
			"skip-ms": { default: "0", type: "string" },
			top: { default: "25", type: "string" },
		},
	});
	const [fileArgument] = positionals;

	if (!fileArgument) {
		throw new Error("Usage: tsx scripts/analyze-profile.ts <profile-file>");
	}

	const file = resolveSafePath(fileArgument);

	if (!PROFILE_EXTENSIONS.some((extension) => file.endsWith(extension))) {
		throw new Error("Only .cpuprofile and .heapprofile files are supported");
	}

	const summary = await analyzeProfile(
		file,
		Number(options.top),
		Number(options["skip-ms"]),
	);

	if (options.output) {
		await writeFile(resolveSafePath(options.output), summary);
	}

	console.log(summary);
};

export { analyzeProfile };

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	await main();
}
