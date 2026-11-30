# Tracing overhead (interleaved A/B runs)

Each scenario: 10 s, 10 connections. Runs were executed one after another in the order off → on → off → on, so that both variants run in the same machine state. Tracing: OpenTelemetry Node SDK with auto-instrumentations (http, @fastify/otel, pg), sampler always on, exporter `none` (spans are created and processed, but not sent).

| Scenario           | Round | Req/s without tracing | Req/s with tracing | Change  | p99 without, ms | p99 with, ms |
| ------------------ | ----- | --------------------- | ------------------ | ------- | --------------- | ------------ |
| health             | 1     | 1357.8                | 1544.8             | 13.8 %  | 14              | 15           |
| health             | 2     | 1443.9                | 1208.2             | -16.3 % | 12              | 17           |
| authenticated-user | 1     | 331.6                 | 269.3              | -18.8 % | 52              | 61           |
| authenticated-user | 2     | 321.7                 | 270.2              | -16.0 % | 49              | 54           |
| activities         | 1     | 145.6                 | 124.9              | -14.2 % | 94              | 113          |
| activities         | 2     | 148.1                 | 125.4              | -15.3 % | 108             | 107          |

Average change of throughput: health: -1.3 %, authenticated-user: -17.4 %, activities: -14.8 %.
