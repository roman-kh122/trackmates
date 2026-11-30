# Load test: baseline

- **connections**: 10
- **date**: 2026-11-30T19:21:08.259Z
- **durationPerScenarioSeconds**: 20
- **node**: v25.2.0
- **rssBeforeMb**: 236.11
- **target**: http://localhost:3101
- **testUsers**: 30

## Throughput and latency

| Scenario             | Type      | Req/s   | Latency avg, ms | p50 | p90 | p99 | max | Requests | Non-2xx | Errors |
| -------------------- | --------- | ------- | --------------- | --- | --- | --- | --- | -------- | ------- | ------ |
| health               | framework | 11417.2 | 0.2             | 0   | 1   | 2   | 12  | 228329   | 0       | 0      |
| authenticated-user   | db        | 1459.3  | 6.35            | 6   | 9   | 11  | 35  | 29186    | 0       | 0      |
| activities           | db        | 300.8   | 32.78           | 32  | 45  | 63  | 86  | 6016     | 0       | 0      |
| followings           | db        | 541.96  | 17.97           | 17  | 21  | 28  | 37  | 10839    | 0       | 0      |
| potential-followings | db        | 478.1   | 20.44           | 20  | 24  | 31  | 51  | 9562     | 0       | 0      |
| user-courses         | db        | 565.85  | 17.19           | 17  | 20  | 27  | 43  | 11317    | 0       | 0      |
| sign-in              | cpu       | 78.35   | 127.19          | 106 | 204 | 212 | 223 | 1567     | 0       | 0      |
| upload-avatar        | io        | 565.8   | 17.18           | 17  | 21  | 29  | 57  | 11316    | 0       | 0      |

## Resource usage of the backend process during the scenario

| Scenario             | CPU avg, % | CPU max, % | RSS max, MB | Heap used max, MB | Event loop delay p99 max, ms | ELU avg | GC count | GC pause total, ms |
| -------------------- | ---------- | ---------- | ----------- | ----------------- | ---------------------------- | ------- | -------- | ------------------ |
| health               | 102.73     | 123.44     | 245.86      | 107.61            | 20.17                        | 0.97    | 165      | 132.21             |
| authenticated-user   | 110.58     | 131.14     | 250.42      | 109.14            | 13.71                        | 1       | 222      | 157.99             |
| activities           | 81.2       | 132.75     | 321.7       | 154.46            | 22.43                        | 0.71    | 165      | 228.13             |
| followings           | 108.23     | 123.41     | 322.82      | 152.23            | 16.78                        | 0.98    | 231      | 224.12             |
| potential-followings | 103.44     | 120.21     | 323.3       | 115.93            | 15.7                         | 0.99    | 219      | 170.62             |
| user-courses         | 106.81     | 118.63     | 323.57      | 111.4             | 15.98                        | 0.99    | 203      | 180.65             |
| sign-in              | 393.63     | 409.15     | 323.58      | 106.18            | 25.15                        | 0.1     | 15       | 12.77              |
| upload-avatar        | 144.25     | 265.22     | 341.84      | 114.86            | 24.99                        | 0.98    | 142      | 169.18             |

Scenario descriptions:

- **health** — Health check (framework overhead + `select 1`)
- **authenticated-user** — JWT verification + user lookup
- **activities** — Activities feed (joins, pagination)
- **followings** — Followings list (joins, pagination)
- **potential-followings** — Potential followings (filtering over all users)
- **user-courses** — User courses with search
- **sign-in** — Sign in (bcrypt password hashing, CPU bound)
- **upload-avatar** — Avatar upload (multipart 16 KB, disk write + DB)
