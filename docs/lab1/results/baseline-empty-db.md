# Load test: baseline-empty-db (before seeding courses and activities)

- **connections**: 10
- **date**: 2026-11-30T11:16:48.800Z
- **durationPerScenarioSeconds**: 20
- **node**: v25.2.0
- **rssBeforeMb**: 234.14
- **target**: http://localhost:3101
- **testUsers**: 30

## Throughput and latency

| Scenario             | Type      | Req/s   | Latency avg, ms | p50 | p90 | p99 | max | Requests | Non-2xx | Errors |
| -------------------- | --------- | ------- | --------------- | --- | --- | --- | --- | -------- | ------- | ------ |
| health               | framework | 13508.8 | 0.11            | 0   | 0   | 1   | 12  | 270170   | 0       | 0      |
| authenticated-user   | db        | 1530.45 | 6.03            | 6   | 8   | 11  | 41  | 30609    | 0       | 0      |
| activities           | db        | 629.05  | 15.41           | 15  | 18  | 22  | 58  | 12581    | 0       | 0      |
| followings           | db        | 589.1   | 16.5            | 16  | 19  | 23  | 35  | 11782    | 0       | 0      |
| potential-followings | db        | 492.25  | 19.85           | 19  | 23  | 28  | 57  | 9845     | 0       | 0      |
| user-courses         | db        | 780.1   | 12.33           | 12  | 14  | 17  | 33  | 15602    | 0       | 0      |
| sign-in              | cpu       | 79.45   | 125.5           | 104 | 201 | 210 | 223 | 1589     | 0       | 0      |
| upload-avatar        | io        | 547.15  | 17.79           | 17  | 22  | 31  | 51  | 10943    | 0       | 0      |

## Resource usage of the backend process during the scenario

| Scenario             | CPU avg, % | CPU max, % | RSS max, MB | Heap used max, MB | Event loop delay p99 max, ms | ELU avg | GC count | GC pause total, ms |
| -------------------- | ---------- | ---------- | ----------- | ----------------- | ---------------------------- | ------- | -------- | ------------------ |
| health               | 100.3      | 126.44     | 240.39      | 108.36            | 21.18                        | 0.96    | 166      | 52.85              |
| authenticated-user   | 109.49     | 137.18     | 248.25      | 110.53            | 15.85                        | 0.99    | 226      | 135.73             |
| activities           | 112.18     | 140.71     | 424.76      | 267.72            | 16.16                        | 1       | 282      | 385.5              |
| followings           | 104.07     | 113.95     | 425.93      | 148.07            | 15.86                        | 0.99    | 240      | 170.68             |
| potential-followings | 100.8      | 106.18     | 426.4       | 159.79            | 16.38                        | 0.99    | 221      | 147.3              |
| user-courses         | 103.26     | 110.85     | 428.07      | 235.65            | 15.95                        | 0.99    | 226      | 169.18             |
| sign-in              | 390.32     | 406.16     | 427.66      | 262.45            | 24.92                        | 0.1     | 17       | 11.69              |
| upload-avatar        | 143.69     | 292.06     | 448.47      | 259.32            | 23.43                        | 0.97    | 138      | 168.5              |

Scenario descriptions:

- **health** — Health check (framework overhead + `select 1`)
- **authenticated-user** — JWT verification + user lookup
- **activities** — Activities feed (joins, pagination)
- **followings** — Followings list (joins, pagination)
- **potential-followings** — Potential followings (filtering over all users)
- **user-courses** — User courses with search
- **sign-in** — Sign in (bcrypt password hashing, CPU bound)
- **upload-avatar** — Avatar upload (multipart 16 KB, disk write + DB)
