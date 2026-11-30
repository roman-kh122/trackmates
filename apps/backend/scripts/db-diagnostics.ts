/**
 * Database diagnostics for performance analysis (Lab 1).
 * Prints table sizes / row counts and EXPLAIN ANALYZE of the query used
 * on every authenticated request (user with details, avatar, subscription, groups, permissions).
 *
 * Usage: npx tsx scripts/db-diagnostics.ts [userId]
 */
import type knex from "knex";

// Loads all modules in the same order as the app does (avoids circular import issues).
import "~/libs/modules/server-application/server-application.js";
import { database } from "~/libs/modules/database/database.js";
import { UserModel } from "~/modules/users/user.model.js";

const DEFAULT_USER_ID = 1;

const userId = Number(process.argv[2] ?? DEFAULT_USER_ID);

database.connect();
const connection = UserModel.knex();

const { rows: tables } = (await connection.raw(`
	select relname as table,
		n_live_tup as rows,
		pg_size_pretty(pg_total_relation_size(relid)) as total_size,
		seq_scan, idx_scan
	from pg_stat_user_tables
	order by pg_total_relation_size(relid) desc
	limit 15
`)) as { rows: Record<string, unknown>[] };

console.table(tables);

const { rows: connections } = (await connection.raw(`
	select state, count(*)::int as connections,
		max(now() - state_change) as longest_in_state,
		max(now() - backend_start) as oldest_connection
	from pg_stat_activity
	where datname = current_database()
	group by state
`)) as { rows: Record<string, unknown>[] };

console.log("\nConnections to the database:");
console.table(connections);

const { rows: active } = (await connection.raw(`
	select pid, now() - query_start as running_for, wait_event_type, wait_event, left(query, 80) as query
	from pg_stat_activity
	where state = 'active' and pid <> pg_backend_pid()
	order by query_start
	limit 10
`)) as { rows: Record<string, unknown>[] };

console.log("\nActive queries:");
console.table(active);

const { rows: settings } = (await connection.raw(`
	select name, setting from pg_settings
	where name in ('max_connections', 'shared_buffers', 'work_mem', 'synchronous_commit', 'fsync')
`)) as { rows: Record<string, unknown>[] };

console.log("\nServer settings:");
console.table(settings);

const query = UserModel.query()
	.findById(userId)
	.withGraphJoined(
		"[userDetails.[avatarFile, subscription], groups.permissions]",
	);

// The first execution fetches table metadata required by withGraphJoined.
await query.clone().execute();
const { bindings, sql } = query.toKnexQuery().toSQL();
const { rows: plan } = (await connection.raw(
	`explain (analyze, buffers) ${sql}`,
	bindings as knex.Knex.RawBinding[],
)) as { rows: { "QUERY PLAN": string }[] };

console.log("\nEXPLAIN ANALYZE of the authenticated user query:\n");
console.log(plan.map((row) => row["QUERY PLAN"]).join("\n"));

await database.disconnect();
