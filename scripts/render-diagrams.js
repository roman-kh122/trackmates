/**
 * C4 model diagrams of TrackMates ("diagrams as code").
 * Generates Graphviz DOT with C4 notation and renders SVG + PNG into docs/architecture.
 *
 * Usage: npm run docs:diagrams
 */
import { Graphviz } from "@hpcc-js/wasm-graphviz";
import { Resvg } from "@resvg/resvg-js";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const OUTPUT = resolve(import.meta.dirname, "../docs/architecture");
const PNG_WIDTH = 2400;

const Color = {
	BOUNDARY: "#444444",
	COMPONENT: "#85BBF0",
	CONTAINER: "#438DD5",
	EXTERNAL: "#999999",
	OBSERVABILITY: "#2F9E44",
	PERSON: "#08427B",
	SYSTEM: "#1168BD",
	TELEMETRY: "#E8590C",
};

/**
 * @param {string} text
 * @returns {string}
 */
const escape = (text) =>
	text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * @param {{ id: string, name: string, type: string, technology?: string, description: string,
 *   color: string, shape?: string, fontColor?: string }} element
 * @returns {string}
 */
const node = ({
	color,
	description,
	fontColor = "white",
	id,
	name,
	shape = "box",
	technology,
	type,
}) => {
	const kind = technology ? `[${type}: ${technology}]` : `[${type}]`;
	const label = [
		`<b>${escape(name)}</b>`,
		`<font point-size="10">${escape(kind)}</font>`,
		"",
		...description.split("\n").map((line) => escape(line)),
	].join("<br/>");

	return `  ${id} [label=<${label}>, shape=${shape}, style="rounded,filled", fillcolor="${color}", color="${color}", fontcolor="${fontColor}"];`;
};

/**
 * @param {string} from
 * @param {string} to
 * @param {string} label
 * @param {{ technology?: string, telemetry?: boolean }} [options]
 * @returns {string}
 */
const edge = (from, to, label, { technology, telemetry = false } = {}) => {
	const text = technology
		? `${escape(label)}<br/><font point-size="9">[${escape(technology)}]</font>`
		: escape(label);
	const style = telemetry
		? `color="${Color.TELEMETRY}", fontcolor="${Color.TELEMETRY}", style=dashed, penwidth=1.6`
		: `color="#707070", fontcolor="#404040"`;

	return `  ${from} -> ${to} [label=<${text}>, ${style}];`;
};

/**
 * @param {string} id
 * @param {string} label
 * @param {string[]} content
 * @returns {string}
 */
const boundary = (id, label, content) =>
	[
		`  subgraph cluster_${id} {`,
		`    label=<<b>${escape(label)}</b>>; style="dashed,rounded"; color="${Color.BOUNDARY}"; fontcolor="${Color.BOUNDARY}"; fontsize=13; margin=18;`,
		...content.map((line) => `  ${line}`),
		"  }",
	].join("\n");

/**
 * @param {string} title
 * @param {string[]} body
 * @param {string} [rankdir]
 * @returns {string}
 */
const graph = (title, body, rankdir = "TB") =>
	[
		"digraph G {",
		`  graph [rankdir=${rankdir}, fontname="Arial", fontsize=18, labelloc=t, label=<<b>${escape(title)}</b>>, pad=0.4, nodesep=0.7, ranksep=0.9, splines=spline];`,
		'  node [fontname="Arial", fontsize=12, margin="0.25,0.15", width=2.6];',
		'  edge [fontname="Arial", fontsize=10, arrowsize=0.8];',
		...body,
		"}",
	].join("\n");

const legend = (includeTelemetry = true) =>
	boundary("legend", "Legend", [
		`  legend [shape=plaintext, label=<<table border="0" cellspacing="4">
			<tr><td bgcolor="${Color.PERSON}"><font color="white"> Person </font></td>
					<td bgcolor="${Color.SYSTEM}"><font color="white"> System / container </font></td>
					<td bgcolor="${Color.COMPONENT}"> Component </td>
					<td bgcolor="${Color.EXTERNAL}"><font color="white"> External system </font></td>
					<td bgcolor="${Color.OBSERVABILITY}"><font color="white"> Observability </font></td></tr>
			${includeTelemetry ? `<tr><td colspan="5"><font color="${Color.TELEMETRY}">- - - &gt; telemetry: logs, metrics, traces (collection points)</font></td></tr>` : ""}
		</table>>];`,
	]);

/* ---------------------------- Level 1: System context ---------------------------- */

const contextDiagram = graph("TrackMates — System Context (C4, level 1)", [
	node({
		color: Color.PERSON,
		description: "Tracks progress of own courses,\nfollows friends, chats",
		id: "user",
		name: "Learner",
		shape: "box",
		type: "Person",
	}),
	node({
		color: Color.PERSON,
		description: "Monitors the system:\ndashboards, traces, logs",
		id: "operator",
		name: "Developer / Operator",
		type: "Person",
	}),
	node({
		color: Color.SYSTEM,
		description:
			"Course progress tracking with friends:\nactivities feed, chats, notifications,\npremium subscription",
		id: "trackmates",
		name: "TrackMates",
		type: "Software System",
	}),
	node({
		color: Color.EXTERNAL,
		description: "Course catalogs and\ncourse sections",
		id: "vendors",
		name: "edX / Udemy APIs",
		type: "External System",
	}),
	node({
		color: Color.EXTERNAL,
		description: "Course recommendations",
		id: "openai",
		name: "OpenAI API",
		type: "External System",
	}),
	node({
		color: Color.EXTERNAL,
		description: "Premium subscription payments",
		id: "stripe",
		name: "Stripe",
		type: "External System",
	}),
	node({
		color: Color.EXTERNAL,
		description: "Password reset emails",
		id: "smtp",
		name: "SMTP server",
		type: "External System",
	}),
	node({
		color: Color.OBSERVABILITY,
		description:
			"Jaeger (traces), Prometheus (metrics),\nGrafana (dashboards), JSON logs",
		id: "observability",
		name: "Observability stack",
		type: "Software System",
	}),
	edge("user", "trackmates", "Uses", { technology: "HTTPS, WebSocket" }),
	edge("trackmates", "vendors", "Searches courses", {
		technology: "HTTPS/JSON",
	}),
	edge("trackmates", "openai", "Gets recommendations", {
		technology: "HTTPS/JSON",
	}),
	edge("trackmates", "stripe", "Creates payment intents", {
		technology: "HTTPS/JSON",
	}),
	edge("trackmates", "smtp", "Sends emails", { technology: "SMTP" }),
	edge("trackmates", "observability", "Traces, metrics, logs", {
		technology: "OTLP, Prometheus, JSON",
		telemetry: true,
	}),
	edge("operator", "observability", "Analyzes performance", {
		technology: "HTTPS",
	}),
	legend(),
]);

/* ---------------------------- Level 2: Containers ---------------------------- */

const containerDiagram = graph(
	"TrackMates — Containers (C4, level 2) with metrics / logs / traces collection points",
	[
		node({
			color: Color.PERSON,
			description: "Learner using a browser\n(desktop or PWA)",
			id: "user",
			name: "Learner",
			type: "Person",
		}),
		boundary("trackmates", "TrackMates [Software System]", [
			node({
				color: Color.CONTAINER,
				description:
					"UI: courses, activities, friends,\nchats, notifications, subscription",
				id: "spa",
				name: "Web Application",
				technology: "React 19, Redux, Vite (PWA)",
				type: "Container",
			}),
			node({
				color: Color.CONTAINER,
				description:
					"REST API /api/v1, WebSocket events,\nbusiness logic, auth (JWT), file uploads\n★ pino JSON logs (request id, trace id)\n★ OpenTelemetry tracing\n★ GET /metrics (prom-client)\n★ GET /health (runtime stats)",
				id: "api",
				name: "API Application",
				technology: "Node.js, Fastify 5, Socket.IO",
				type: "Container",
			}),
			node({
				color: Color.CONTAINER,
				description: "Users, courses, progress,\nfriends, chats, notifications",
				id: "db",
				name: "Database",
				shape: "cylinder",
				technology: "PostgreSQL 18",
				type: "Container: Database",
			}),
			node({
				color: Color.CONTAINER,
				description: "Uploaded avatars,\nserved at /uploads",
				id: "files",
				name: "File storage",
				shape: "folder",
				technology: "Local disk / volume",
				type: "Container",
			}),
		]),
		boundary("observability", "Observability stack [docker compose]", [
			node({
				color: Color.OBSERVABILITY,
				description: "Collects and stores traces,\nUI for trace search",
				id: "jaeger",
				name: "Jaeger",
				technology: "Jaeger 2 (OTLP receiver)",
				type: "Container",
			}),
			node({
				color: Color.OBSERVABILITY,
				description: "Scrapes /metrics every 5 s,\ntime series storage",
				id: "prometheus",
				name: "Prometheus",
				technology: "Prometheus 3",
				type: "Container",
			}),
			node({
				color: Color.OBSERVABILITY,
				description:
					"Dashboard: RPS, latency p50/p95/p99,\nerrors, CPU, memory, event loop,\nGC, DB queries, pool, WebSockets",
				id: "grafana",
				name: "Grafana",
				technology: "Grafana 13",
				type: "Container",
			}),
			node({
				color: Color.OBSERVABILITY,
				description: "stdout / LOG_FILE,\none record per request",
				id: "logs",
				name: "Logs",
				shape: "note",
				technology: "pino JSON",
				type: "Container",
			}),
		]),
		node({
			color: Color.EXTERNAL,
			description: "edX, Udemy, OpenAI,\nStripe, SMTP",
			id: "external",
			name: "External services",
			type: "External System",
		}),
		node({
			color: Color.PERSON,
			description: "Dashboards, traces, logs",
			id: "operator",
			name: "Developer / Operator",
			type: "Person",
		}),
		edge("user", "spa", "Uses", { technology: "HTTPS" }),
		edge("spa", "api", "API calls, real-time events", {
			technology: "HTTPS/JSON, WebSocket",
		}),
		edge("api", "db", "Reads / writes", {
			technology: "SQL (knex, objection, pg)",
		}),
		edge("api", "files", "Stores avatars", { technology: "fs" }),
		edge("api", "external", "Calls", { technology: "HTTPS (traceparent)" }),
		edge("api", "jaeger", "① Traces: HTTP, Fastify hooks, SQL, outgoing HTTP", {
			technology: "OTLP/HTTP :4318",
			telemetry: true,
		}),
		edge("prometheus", "api", "② Scrapes metrics", {
			technology: "HTTP GET /metrics",
			telemetry: true,
		}),
		edge("api", "logs", "③ Structured logs with trace_id", {
			technology: "pino",
			telemetry: true,
		}),
		edge("grafana", "prometheus", "PromQL", { technology: "HTTP" }),
		edge("grafana", "jaeger", "Trace search", { technology: "HTTP" }),
		edge("operator", "grafana", "Monitors", { technology: "HTTPS" }),
		edge("operator", "jaeger", "Analyzes traces", { technology: "HTTPS" }),
		legend(),
	],
);

/* ---------------------------- Level 3: API components ---------------------------- */

const component = (
	id,
	name,
	technology,
	description,
	color = Color.COMPONENT,
) =>
	node({
		color,
		description,
		fontColor: color === Color.COMPONENT ? "black" : "white",
		id,
		name,
		technology,
		type: "Component",
	});

const componentDiagram = graph(
	"API Application — Components (C4, level 3) and telemetry collection points",
	[
		node({
			color: Color.CONTAINER,
			description: "React SPA",
			id: "spa",
			name: "Web Application",
			type: "Container",
		}),
		boundary("api", "API Application [Container: Node.js, Fastify]", [
			component(
				"otel",
				"OpenTelemetry bootstrap",
				"instrumentation.ts, OTel Node SDK",
				"Loaded with --import before the app;\nauto-instrumentation of http, Fastify,\npg, undici, Socket.IO",
				Color.OBSERVABILITY,
			),
			component(
				"hooks",
				"Request hooks",
				"Fastify onRequest/onSend/onResponse",
				"x-request-id, x-trace-id,\nrequest log, HTTP metrics",
				Color.OBSERVABILITY,
			),
			component(
				"auth",
				"Authorization plugin",
				"Fastify plugin, jose (JWT)",
				"Verifies JWT, loads user\nwith groups and permissions",
			),
			component(
				"controllers",
				"Controllers",
				"auth, users, courses, activities,\nfriends, chats, files, ...",
				"Routes /api/v1/*, validation (Zod)",
			),
			component("services", "Services", "TypeScript classes", "Business logic"),
			component(
				"repositories",
				"Repositories",
				"objection ORM, knex",
				"Data access, mapping to entities",
			),
			component(
				"database",
				"Database module",
				"knex pool (tarn), pg",
				"Connection pool,\nSQL query duration metrics",
				Color.OBSERVABILITY,
			),
			component(
				"fileservice",
				"File service",
				"fs/promises",
				"Saves uploads to disk",
			),
			component(
				"socket",
				"Socket service",
				"Socket.IO",
				"Chat and notification events",
			),
			component(
				"clients",
				"External API clients",
				"openai, stripe, fetch (edX, Udemy), nodemailer",
				"Calls to external services",
			),
			component(
				"logger",
				"Logger",
				"pino",
				"JSON logs, level, file output,\ntrace_id / span_id mixin",
				Color.OBSERVABILITY,
			),
			component(
				"metrics",
				"Metrics module",
				"prom-client",
				"GET /metrics: process, HTTP,\nDB, pool, WebSocket metrics",
				Color.OBSERVABILITY,
			),
			component(
				"monitor",
				"Runtime monitor",
				"perf_hooks",
				"GET /health: CPU, memory,\nevent loop delay / ELU, GC",
				Color.OBSERVABILITY,
			),
		]),
		node({
			color: Color.CONTAINER,
			description: "PostgreSQL",
			id: "db",
			name: "Database",
			shape: "cylinder",
			type: "Container",
		}),
		node({
			color: Color.EXTERNAL,
			description: "edX, Udemy, OpenAI, Stripe, SMTP",
			id: "external",
			name: "External services",
			type: "External System",
		}),
		node({
			color: Color.OBSERVABILITY,
			description: "Jaeger, Prometheus, Grafana",
			id: "observability",
			name: "Observability stack",
			type: "Container",
		}),
		edge("spa", "hooks", "HTTPS /api/v1", { technology: "JSON" }),
		edge("spa", "socket", "WebSocket"),
		edge("hooks", "auth", "every request"),
		edge("auth", "controllers", "authorized request"),
		edge("controllers", "services", "calls"),
		edge("services", "repositories", "calls"),
		edge("repositories", "database", "queries"),
		edge("database", "db", "SQL", { technology: "pg" }),
		edge("services", "fileservice", "uploads"),
		edge("services", "socket", "emits events"),
		edge("services", "clients", "calls"),
		edge("clients", "external", "HTTPS", { technology: "traceparent" }),
		edge("hooks", "logger", "request log", { telemetry: true }),
		edge("hooks", "metrics", "HTTP duration", { telemetry: true }),
		edge("database", "metrics", "query duration, pool", { telemetry: true }),
		edge("socket", "metrics", "clients", { telemetry: true }),
		edge("otel", "observability", "spans", {
			technology: "OTLP/HTTP",
			telemetry: true,
		}),
		edge("observability", "metrics", "scrape /metrics", { telemetry: true }),
		edge("logger", "observability", "JSON logs", { telemetry: true }),
		legend(),
	],
);

/* ---------------------------- CI pipeline (dynamic view) ---------------------------- */

const pipelineDiagram = graph(
	"CI pipeline (GitHub Actions) — build, tests, code analysis, vulnerability scan",
	[
		node({
			color: Color.PERSON,
			description: "push / pull request to main",
			id: "dev",
			name: "Developer",
			type: "Person",
		}),
		boundary("gha", "GitHub Actions: .github/workflows/ci.yml", [
			node({
				color: Color.CONTAINER,
				description:
					"npm ci, .editorconfig check,\nbuild shared/backend/frontend,\nVitest + coverage (lcov),\nmigrations on PostgreSQL service,\nsmoke test /health, /metrics",
				id: "build",
				name: "1. Build and test",
				type: "Job",
			}),
			node({
				color: Color.CONTAINER,
				description: "ESLint, TypeScript, Stylelint,\nknip (non-blocking)",
				id: "lint",
				name: "Lint",
				type: "Job",
			}),
			node({
				color: Color.CONTAINER,
				description:
					"Static analysis + coverage\n(bugs, vulnerabilities,\ncode smells, duplications)",
				id: "sonar",
				name: "2. SonarQube Cloud",
				type: "Job",
			}),
			node({
				color: Color.CONTAINER,
				description:
					"fs scan: dependencies, secrets,\nmisconfig (Dockerfile, compose);\nimage scan; fails on fixable CRITICAL",
				id: "trivy",
				name: "3. Trivy",
				type: "Job",
			}),
		]),
		node({
			color: Color.EXTERNAL,
			description: "Quality gate, issues, coverage",
			id: "sonarcloud",
			name: "SonarQube Cloud",
			type: "External System",
		}),
		node({
			color: Color.EXTERNAL,
			description: "Code scanning alerts (SARIF),\nartifacts, job summary",
			id: "security",
			name: "GitHub Security / Artifacts",
			type: "External System",
		}),
		edge("dev", "build", "triggers"),
		edge("dev", "lint", "triggers"),
		edge("build", "sonar", "coverage artifact"),
		edge("build", "trivy", "on success"),
		edge("sonar", "sonarcloud", "analysis", { technology: "SONAR_TOKEN" }),
		edge("trivy", "security", "reports", { technology: "SARIF, table" }),
		legend(false),
	],
	"LR",
);

const diagrams = {
	"c4-1-context": contextDiagram,
	"c4-2-containers": containerDiagram,
	"c4-3-api-components": componentDiagram,
	"ci-pipeline": pipelineDiagram,
};

const graphviz = await Graphviz.load();
await mkdir(OUTPUT, { recursive: true });

for (const [name, dot] of Object.entries(diagrams)) {
	const svg = graphviz.dot(dot);
	const png = new Resvg(svg, {
		background: "white",
		fitTo: { mode: "width", value: PNG_WIDTH },
		font: { defaultFontFamily: "Arial", loadSystemFonts: true },
	})
		.render()
		.asPng();

	await writeFile(join(OUTPUT, `${name}.dot`), `${dot}\n`);
	await writeFile(join(OUTPUT, `${name}.svg`), svg);
	await writeFile(join(OUTPUT, `${name}.png`), png);
	console.log(`docs/architecture/${name}.{dot,svg,png}`);
}
