/**
 * Micro-benchmark of database access layers (Lab 1, performance analysis).
 * Compares sequential latency of the same lookups done with raw SQL, the knex
 * query builder and the objection ORM (withGraphJoined, as used by the
 * authorization plugin on every authenticated request).
 *
 * Usage: npx tsx scripts/db-benchmark.ts [userId] [iterations]
 */
// Loads all modules in the same order as the app does (avoids circular import issues).
import "~/libs/modules/server-application/server-application.js";
import { database } from "~/libs/modules/database/database.js";
import { UserModel } from "~/modules/users/user.model.js";

const DEFAULT_ITERATIONS = 1000;
const PERCENTILE_50 = 0.5;
const PERCENTILE_99 = 0.99;
const PRECISION = 3;

const userId = Number(process.argv[2] ?? 1);
const iterations = Number(process.argv[3] ?? DEFAULT_ITERATIONS);

const percentile = (sorted: number[], value: number): string =>
	(sorted[Math.floor(sorted.length * value)] ?? 0).toFixed(PRECISION);

const bench = async (
	name: string,
	run: () => Promise<unknown>,
): Promise<{ name: string; p50: string; p99: string }> => {
	await run();
	const times: number[] = [];

	for (let index = 0; index < iterations; index++) {
		const startedAt = performance.now();
		await run();
		times.push(performance.now() - startedAt);
	}

	times.sort((first, second) => first - second);

	return {
		name,
		p50: percentile(times, PERCENTILE_50),
		p99: percentile(times, PERCENTILE_99),
	};
};

database.connect();
const knex = UserModel.knex();

const results = [
	await bench("raw: select 1", () => knex.raw("select 1")),
	await bench("knex: user by primary key", () =>
		knex("users").where({ id: userId }).first(),
	),
	await bench(
		"objection: user by primary key",
		async () => await UserModel.query().findById(userId).execute(),
	),
	await bench(
		"objection: user + details, avatar, subscription, groups, permissions (withGraphJoined)",
		async () =>
			await UserModel.query()
				.findById(userId)
				.withGraphJoined(
					"[userDetails.[avatarFile, subscription], groups.permissions]",
				)
				.execute(),
	),
];

console.log(`Sequential latency, ${String(iterations)} iterations, ms:`);
console.table(results);

await database.disconnect();
