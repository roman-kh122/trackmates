# Data volume experiment: activities feed and user courses

Seeded with `scripts/seed-load-data.ts` (30 test users, main user follows all of them). Each scenario: 15 s, 10 connections. Runs were executed in the order empty → small → medium → large → large → medium → small → empty; values are averages of the two passes.

| Data volume | Activities (likes / comments) | Feed req/s | Feed p99, ms | Backend CPU during feed, % | User courses req/s | User courses p99, ms |
| ----------- | ----------------------------- | ---------- | ------------ | -------------------------- | ------------------ | -------------------- |
| empty       | 0                             | 593.3      | 28.5         | 108.5                      | 736.8              | 22.5                 |
| small       | 60 (≈110 / ≈50)               | 511.4      | 30.5         | 103.5                      | 636.5              | 24                   |
| medium      | 900 (1682 / 857)              | 277.6      | 58           | 63.8                       | 595.5              | 26.5                 |
| large       | 4800 (9589 / 4803)            | 61.2       | 203.5        | 22                         | 505.5              | 54                   |

One feed request at 4800 activities (`scripts/explain-feed.ts`, see `explain-feed-4800-activities.txt`): ≈57 ms in total — main query ≈48 ms (of which ≈35 ms are correlated count subqueries doing sequential scans of `activity_likes` and `comments`: no index on `activity_id`), pagination count query ≈8 ms.
