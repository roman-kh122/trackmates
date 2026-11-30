/**
 * Captures the SQL queries executed by the activities feed
 * (ActivityRepository.findAll) and prints EXPLAIN ANALYZE for each of them.
 *
 * Usage (from apps/backend): npx tsx scripts/explain-feed.ts [userId]
 */
import type knex from "knex";

// Loads all modules in the same order as the app does (avoids circular import issues).
import "~/libs/modules/server-application/server-application.js";
import { database } from "~/libs/modules/database/database.js";
import { ActivityModel } from "~/modules/activities/activities.js";
import { ActivityRepository } from "~/modules/activities/activity.repository.js";

const userId = Number(process.argv[2] ?? 3);

database.connect();
const connection = ActivityModel.knex();
const repository = new ActivityRepository(ActivityModel);

// Warm up (table metadata for withGraphJoined).
await repository.findAll({ count: 10, page: 0, userId });

const queries: { bindings: knex.Knex.RawBinding[]; sql: string }[] = [];
const listener = (query: {
	bindings: knex.Knex.RawBinding[];
	sql: string;
}): void => {
	queries.push({ bindings: query.bindings, sql: query.sql });
};

connection.on("query", listener);
const startedAt = performance.now();
const result = await repository.findAll({ count: 10, page: 0, userId });
const durationMs = performance.now() - startedAt;
connection.off("query", listener);

console.log(
	`findAll: total ${String(result.total)}, items ${String(result.items.length)}, ${durationMs.toFixed(1)} ms, SQL queries: ${String(queries.length)}\n`,
);

for (const [index, query] of queries.entries()) {
	// The captured SQL uses native pg placeholders ($1, $2…), so it is run through the pg client.
	const client = (await connection.client.acquireConnection()) as {
		query: (
			sql: string,
			values: unknown[],
		) => Promise<{ rows: { "QUERY PLAN": string }[] }>;
	};
	const { rows } = await client.query(
		`explain (analyze, buffers off) ${query.sql}`,
		query.bindings as unknown[],
	);
	await connection.client.releaseConnection(client);
	const plan = rows.map((row) => row["QUERY PLAN"]);

	console.log(`--- query ${String(index + 1)}: ${query.sql.slice(0, 120)}…`);
	console.log(plan.join("\n"));
	console.log();
}

await database.disconnect();
