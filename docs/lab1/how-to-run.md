# Lab 1 — how to reproduce (tasks 1–4)

All commands are run from the repository root unless stated otherwise.

## Preparation

```powershell
npm install
npm run build:shared
npm run build:backend
```

`apps/backend/.env` must exist (see `apps/backend/.env.example`), the database must be migrated:

```powershell
npm run migrate:dev -w apps/backend
```

## Logging

The backend uses [pino](https://getpino.io) (structured logs).

| Variable                    | Meaning                                                               |
| --------------------------- | --------------------------------------------------------------------- |
| `LOG_LEVEL`                 | `trace`/`debug`/`info`/`warn`/`error` (default `info`)                |
| `LOG_FORMAT`                | `pretty` (default for `NODE_ENV=local`) or `json`                     |
| `LOG_FILE`                  | optional file where JSON logs are duplicated, e.g. `logs/backend.log` |
| `RUNTIME_STATS_INTERVAL_MS` | log CPU / memory / event loop / GC every N ms (0 = off)               |

Every request gets an id (`x-request-id`, taken from the incoming header or generated) and produces
one `Request completed` record with method, route, status code, duration and user id.
When tracing is on, every log record contains `trace_id` and `span_id`, and the response contains
the `x-trace-id` header, so a log line can be matched with the trace in Jaeger.

`GET /health` returns database status and the latest runtime stats (1 s window):
CPU %, RSS / heap, event loop delay (p50/p99/max), event loop utilization, GC count and pause time.

## Tracing (OpenTelemetry + Jaeger)

1. Install Docker Desktop and start Jaeger:

   ```powershell
   docker compose up -d
   ```

2. Start the backend as usual (`npm run start:dev -w apps/backend`): `src/instrumentation.ts`
   is loaded with `--import` before the application and sends traces via OTLP to `http://localhost:4318`.
3. Open Jaeger UI: http://localhost:16686, service `trackmates-backend`.

Instrumented: incoming HTTP (Fastify routes and hooks), PostgreSQL (`pg`) and `knex` queries,
outgoing HTTP calls (`undici`/`http`: edX, Udemy, OpenAI, Stripe) with W3C `traceparent` propagation,
Socket.IO. Tracing is configured with standard variables: `OTEL_SDK_DISABLED`, `OTEL_TRACES_EXPORTER`
(`otlp` | `console` | `none`), `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_TRACES_SAMPLER`.

Without Docker traces can be printed to the console:

```powershell
$env:OTEL_TRACES_EXPORTER="console"; npm run start:dev -w apps/backend
```

## Load test (baseline performance analysis)

Start the backend (built version, without tracing, to measure the application itself):

```powershell
npm run start:prof -w apps/backend
```

In another terminal:

```powershell
npm run load-test -w apps/backend -- --url http://localhost:3001 --label baseline --duration 20
```

Results are written to `docs/lab1/results/<label>.md` and `.json`.
The script creates test users `loadtest.user<N>@trackmates.test` (password from `LOAD_TEST_PASSWORD`,
default is in `apps/backend/scripts/load-test.ts`) and deletes the avatars it uploaded.

## Profiling

Build the backend first (`npm run build:backend`). Then, from `apps/backend`:

| Command                                                                            | Tool                                          | Result                                                                                                             |
| ---------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm run profile -- --mode cpu --scenarios activities --label cpu-activities`      | `node --cpu-prof` + load test                 | `docs/lab1/profiles/<label>.cpuprofile` + `<label>-summary.md` (top packages / functions by CPU, startup excluded) |
| `npm run profile -- --mode heap --scenarios activities,upload-avatar --label heap` | `node --heap-prof` + load test                | `.heapprofile` + summary (allocations by package / function)                                                       |
| `npm run profile -- --mode cpu --tracing ...`                                      | same, with OpenTelemetry loaded               | measures tracing overhead                                                                                          |
| `npm run profile:analyze -- <file> [--skip-ms N]`                                  | summary of any `.cpuprofile` / `.heapprofile` | markdown tables                                                                                                    |
| `npm run profile:cpu` / `npm run profile:heap-sampling`                            | manual mode: run, load, stop with `Ctrl+C`    | profile in `profiles/`                                                                                             |
| `npm run profile:inspect`                                                          | `node --inspect`                              | attach Chrome DevTools (`chrome://inspect`)                                                                        |
| `npx tsx scripts/db-benchmark.ts <userId>`                                         | micro-benchmark                               | latency of raw SQL vs knex vs objection                                                                            |
| `npx tsx scripts/db-diagnostics.ts <userId>`                                       | PostgreSQL statistics                         | table sizes, scans, connections, `EXPLAIN ANALYZE`                                                                 |

`profile` starts the backend on port 3101, runs the load test, stops the backend with an IPC
`shutdown` message (works on Windows, where signals cannot be sent to another process) and V8 writes the profile.
Open `.cpuprofile` in Chrome DevTools (Performance → Load profile) or https://www.speedscope.app,
`.heapprofile` in Chrome DevTools (Memory → Load profile).

Clinic.js (suggested in the lab guide) is not used: version 13 does not work on Node.js 25
(exits without a report), the project is not maintained since 2023.

## Notes on measurements

Absolute numbers on a laptop depend a lot on the machine state (background apps, P/E cores,
power plan). Compare variants by running them one after another (A/B), close heavy apps,
keep the laptop plugged in, and run the load test from a foreground terminal.
When Jaeger is not running, use `OTEL_TRACES_EXPORTER=none` — exporting to an unreachable
collector slows the backend down significantly.

## Metrics (Prometheus + Grafana)

`GET http://localhost:3001/metrics` — Prometheus metrics of the backend.

```powershell
docker compose up -d
```

- Prometheus: http://localhost:9090 (target `trackmates-backend` must be `UP` on the Status → Targets page)
- Grafana: http://localhost:3002 (admin / admin), dashboard **TrackMates → TrackMates backend**
- Jaeger: http://localhost:16686

Generate traffic with `npm run load-test -w apps/backend -- --url http://localhost:3001 --duration 30`
and watch the dashboard.

## Tests

```powershell
npm test
npm run test:coverage
```

Coverage reports (lcov) are written to `apps/backend/coverage` and `packages/shared/coverage`.

## Code analysis

The results of a one-off local analysis with SonarJS rules (the analyzer used by SonarQube) are in `docs/lab1/results/sonar-local.md`.

SonarQube Cloud:

1. Sign in to https://sonarcloud.io with GitHub, import the repository (organization + project).
2. In the project: Administration → Analysis Method → turn **off** Automatic Analysis (CI analysis is used).
3. My Account → Security → generate a token.
4. GitHub repository → Settings → Secrets and variables → Actions:
   - secret `SONAR_TOKEN` — the token;
   - variables `SONAR_ORGANIZATION` and `SONAR_PROJECT_KEY` — values from SonarQube Cloud.

## .editorconfig check

```powershell
npm run check:editorconfig
```

## Trivy

Windows: download `trivy_<version>_windows-64bit.zip` from https://github.com/aquasecurity/trivy/releases,
unpack `trivy.exe`, then from the repository root:

```powershell
trivy fs --scanners vuln,secret,misconfig --severity LOW,MEDIUM,HIGH,CRITICAL .
```

With Docker (also scans the image):

```powershell
docker build -t trackmates .
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:0.76.2 image trackmates
```

## CI (GitHub Actions)

The project is not a git repository yet. To run CI:

```powershell
git init -b main
git add .
git commit -m "chore: lab 1 setup"
git remote add origin https://github.com/<user>/trackmates.git
git push -u origin main
```

The workflow `.github/workflows/ci.yml` runs on every push / pull request to `main`
(Actions tab): build and tests → SonarQube Cloud → Trivy. Trivy reports are in the job summary and
in the `trivy-reports` artifact; with a public repository they also appear in Security → Code scanning.

## C4 diagrams

```powershell
npm run docs:diagrams
```

Renders `docs/architecture/*.svg|png` from `scripts/render-diagrams.js`.

## Docker notes

- Docker Desktop is installed per user: `C:\Users\<user>\AppData\Local\Programs\DockerDesktop`.
  If `docker` is not found, add `...\DockerDesktop\resources\bin` to `PATH` or start Docker Desktop once.
- The image runs migrations from the compiled `.js` files. A database that was migrated in development
  with `npm run migrate:dev` (`.ts` files) is reported by knex as "migration directory is corrupt";
  for such a database start the container without migrations:
  `docker run ... trackmates node --import ./src/instrumentation.js ./src/index.js`.
- In `apps/backend/.env` for a container use `host.docker.internal` instead of `localhost` in `DB_CONNECTION_STRING`.
