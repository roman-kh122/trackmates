/**
 * Seeds realistic data for load tests: courses with sections, courses of the
 * test users, completed sections, activities (as the app creates them on
 * "finish section"), likes and comments.
 *
 * All data is marked: courses have vendor_course_id "loadtest-<n>", and only
 * test users (loadtest.user<N>@trackmates.test, created by load-test.ts) get
 * courses, activities, likes and comments.
 *
 * Usage (from apps/backend):
 *   npx tsx scripts/seed-load-data.ts --courses-per-user 5 --sections 10 --completion 0.6
 *   npx tsx scripts/seed-load-data.ts --clean      # remove all seeded data
 *
 * Options:
 *   --courses           courses in the catalog (default 50)
 *   --sections          sections per course (default 10)
 *   --courses-per-user  courses added by every test user (default 5)
 *   --completion        share of completed sections, 0..1 (default 0.6)
 *   --likes             average likes per activity (default 2)
 *   --comments          average comments per activity (default 1)
 *   --clean             only remove previously seeded data
 */
import { parseArgs } from "node:util";

// Loads all modules in the same order as the app does (avoids circular import issues).
import "~/libs/modules/server-application/server-application.js";
import { database } from "~/libs/modules/database/database.js";
import { UserModel } from "~/modules/users/user.model.js";

const TEST_USERS_PATTERN = "loadtest.user%@trackmates.test";
const COURSE_KEY_PREFIX = "loadtest-";
const CHUNK_SIZE = 1000;
const MINUTE_MS = 60_000;

const { values: options } = parseArgs({
	options: {
		clean: { default: false, type: "boolean" },
		comments: { default: "1", type: "string" },
		completion: { default: "0.6", type: "string" },
		courses: { default: "50", type: "string" },
		"courses-per-user": { default: "5", type: "string" },
		likes: { default: "2", type: "string" },
		sections: { default: "10", type: "string" },
	},
});

database.connect();
const knex = UserModel.knex();

// Note: the app's knex instance maps column names to camelCase in results.
// Deterministic pseudo-random generator (same data for the same options).
let seed = 42;
const random = (): number => {
	seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;

	return seed / 2_147_483_648;
};

const insertChunks = async <T extends Record<string, unknown>>(
	table: string,
	rows: T[],
	returning?: string,
): Promise<Record<string, unknown>[]> => {
	const result: Record<string, unknown>[] = [];

	for (let index = 0; index < rows.length; index += CHUNK_SIZE) {
		const chunk = rows.slice(index, index + CHUNK_SIZE);
		const inserted = (await (returning
			? knex(table).insert(chunk).returning(returning)
			: knex(table).insert(chunk))) as Record<string, unknown>[];

		if (returning) {
			result.push(...inserted);
		}
	}

	return result;
};

const getTestUserIds = async (): Promise<number[]> => {
	const rows = (await knex("users")
		.select("id")
		.where("email", "like", TEST_USERS_PATTERN)
		.orderBy("id")) as { id: number }[];

	return rows.map((row) => row.id);
};

const clean = async (): Promise<void> => {
	const userIds = await getTestUserIds();

	// Section statuses and courses_to_users are removed by ON DELETE CASCADE.
	const courses = await knex("courses")
		.where("vendor_course_id", "like", `${COURSE_KEY_PREFIX}%`)
		.delete();
	const comments = await knex("comments").whereIn("user_id", userIds).delete();
	const likes = await knex("activity_likes")
		.whereIn("user_id", userIds)
		.delete();
	const activities = await knex("activities")
		.whereIn("user_id", userIds)
		.delete();

	console.log(
		`Removed: ${String(courses)} courses (with sections and statuses), ${String(activities)} activities, ${String(likes)} likes, ${String(comments)} comments`,
	);
};

const seedData = async (): Promise<void> => {
	const userIds = await getTestUserIds();

	if (userIds.length === 0) {
		throw new Error(
			"No test users. Run the load test once first: npm run load-test -- --scenarios health",
		);
	}

	const coursesCount = Number(options.courses);
	const sectionsPerCourse = Number(options.sections);
	const coursesPerUser = Math.min(
		Number(options["courses-per-user"]),
		coursesCount,
	);
	const completion = Number(options.completion);

	const vendor = (await knex("vendors")
		.select("id")
		.where({ key: "edx" })
		.first()) as { id: number } | undefined;

	if (!vendor) {
		throw new Error("Vendor 'edx' not found");
	}

	const now = Date.now();

	// 1. Course catalog with sections.
	const courses = (await insertChunks(
		"courses",
		Array.from({ length: coursesCount }, (_, index) => ({
			description: `Seeded course for load testing #${String(index + 1)}`,
			image: null,
			title: `Load Test Course ${String(index + 1)}`,
			url: `https://loadtest.trackmates.test/courses/${String(index + 1)}`,
			vendor_course_id: `${COURSE_KEY_PREFIX}${String(index + 1)}`,
			vendor_id: vendor.id,
		})),
		"id",
	)) as { id: number }[];

	const sections = (await insertChunks(
		"course_sections",
		courses.flatMap((course) =>
			Array.from({ length: sectionsPerCourse }, (_, index) => ({
				course_id: course.id,
				title: `Section ${String(index + 1)}`,
			})),
		),
		"*",
	)) as { courseId: number; id: number; title: string }[];

	const sectionsByCourse = new Map<number, typeof sections>();

	for (const section of sections) {
		sectionsByCourse.set(section.courseId, [
			...(sectionsByCourse.get(section.courseId) ?? []),
			section,
		]);
	}

	const courseTitles = new Map(
		courses.map((course, index) => [
			course.id,
			`Load Test Course ${String(index + 1)}`,
		]),
	);

	// 2. Courses of every test user.
	const userCourses = userIds.flatMap((userId, userIndex) =>
		Array.from({ length: coursesPerUser }, (_, index) => ({
			course_id: (
				courses[(userIndex * 7 + index) % courses.length] as {
					id: number;
				}
			).id,
			user_id: userId,
		})),
	);
	await insertChunks("courses_to_users", userCourses);

	// 3. Completed sections (first N% of every course of every user).
	const statuses = userCourses.flatMap(({ course_id, user_id }) => {
		const courseSections = sectionsByCourse.get(course_id) ?? [];
		const completed = Math.round(courseSections.length * completion);

		return courseSections.slice(0, completed).map((section) => ({
			course_section_id: section.id,
			status: "completed",
			user_id,
		}));
	});
	const insertedStatuses = (await insertChunks(
		"section_statuses",
		statuses,
		"*",
	)) as { courseSectionId: number; id: number; userId: number }[];

	// 4. Activities, as SectionStatusService creates them on "finish section".
	const sectionsById = new Map(
		sections.map((section) => [section.id, section]),
	);
	const activities = (await insertChunks(
		"activities",
		insertedStatuses.map((status) => {
			const section = sectionsById.get(status.courseSectionId) as {
				courseId: number;
				id: number;
				title: string;
			};
			const date = new Date(
				now - Math.floor(random() * 30 * 24 * 60) * MINUTE_MS,
			);

			return {
				action_id: status.id,
				created_at: date,
				payload: JSON.stringify({
					courseId: section.courseId,
					courseTitle: courseTitles.get(section.courseId),
					id: section.id,
					title: section.title,
					vendorId: vendor.id,
				}),
				type: "finish-section",
				updated_at: date,
				user_id: status.userId,
			};
		}),
		"id",
	)) as { id: number }[];

	// 5. Likes and comments from random test users.
	const pickUsers = (average: number): number[] => {
		const count = Math.min(
			userIds.length,
			Math.floor(random() * (average * 2 + 1)),
		);
		const picked = new Set<number>();

		while (picked.size < count) {
			picked.add(userIds[Math.floor(random() * userIds.length)] as number);
		}

		return [...picked];
	};

	const likes = activities.flatMap((activity) =>
		pickUsers(Number(options.likes)).map((userId) => ({
			activity_id: activity.id,
			user_id: userId,
		})),
	);
	await insertChunks("activity_likes", likes);

	const comments = activities.flatMap((activity) =>
		pickUsers(Number(options.comments)).map((userId) => ({
			activity_id: activity.id,
			text: "Great progress, keep going!",
			user_id: userId,
		})),
	);
	await insertChunks("comments", comments);

	console.log(
		[
			`Test users: ${String(userIds.length)}`,
			`Courses: ${String(courses.length)} × ${String(sectionsPerCourse)} sections`,
			`User courses: ${String(userCourses.length)}`,
			`Completed sections / activities: ${String(activities.length)}`,
			`Likes: ${String(likes.length)}, comments: ${String(comments.length)}`,
		].join("\n"),
	);
};

try {
	await clean();

	if (!options.clean) {
		await seedData();
	}
} finally {
	await database.disconnect();
}
