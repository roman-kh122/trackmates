# Tracing overhead on the seeded database (interleaved A/B)

900 activities, 1682 likes, 857 comments. Each scenario 10 s, 10 connections, order off → on → off → on. OpenTelemetry with exporter `none`.

| Scenario           | Round | Without tracing, req/s | With tracing, req/s | Change  |
| ------------------ | ----- | ---------------------- | ------------------- | ------- |
| authenticated-user | 1     | 1227.3                 | 1019.1              | -17.0 % |
| authenticated-user | 2     | 1211.1                 | 1004.1              | -17.1 % |
| activities         | 1     | 293.3                  | 298.5               | 1.8 %   |
| activities         | 2     | 292.11                 | 246.3               | -15.7 % |

Average: authenticated-user: -17.0 %, activities: -7.0 %.
