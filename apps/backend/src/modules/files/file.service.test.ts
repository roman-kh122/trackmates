import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ContentType } from "~/libs/enums/enums.js";

import { FileEntity } from "./file.entity.js";
import { type FileRepository } from "./file.repository.js";
import { FileService } from "./file.service.js";

const createRepository = (): FileRepository => {
	return {
		create: vi.fn((entity: FileEntity) => {
			const { contentType, url } = entity.toNewObject();

			return Promise.resolve(
				FileEntity.initialize({
					contentType,
					createdAt: "2026-01-01T00:00:00.000Z",
					id: 1,
					updatedAt: "2026-01-01T00:00:00.000Z",
					url,
				}),
			);
		}),
	} as unknown as FileRepository;
};

describe("FileService (local disk storage)", () => {
	let uploadsDirectory: string;

	beforeEach(async () => {
		uploadsDirectory = await mkdtemp(join(tmpdir(), "trackmates-uploads-"));
	});

	afterEach(async () => {
		await rm(uploadsDirectory, { force: true, recursive: true });
	});

	it("writes the file to the uploads directory and returns a public url", async () => {
		const fileService = new FileService({
			fileRepository: createRepository(),
			uploadsDirectory,
			userService: { addAvatar: vi.fn() } as never,
		});

		const content = Buffer.from("png-content");
		const file = await fileService.create({
			buffer: content,
			contentType: ContentType.PNG,
			fileName: "avatar.png",
		});

		const [storedFileName] = await readdir(uploadsDirectory);

		expect(storedFileName).toMatch(/^[\da-f-]{36}\.png$/);
		expect(file.url).toBe(`/uploads/${String(storedFileName)}`);
		expect(
			await readFile(join(uploadsDirectory, String(storedFileName))),
		).toEqual(content);
	});

	it("does not use the client file name (prevents path traversal)", async () => {
		const fileService = new FileService({
			fileRepository: createRepository(),
			uploadsDirectory,
			userService: { addAvatar: vi.fn() } as never,
		});

		const file = await fileService.create({
			buffer: Buffer.from("x"),
			contentType: ContentType.JPEG,
			fileName: "../../etc/passwd",
		});

		expect(file.url).not.toContain("..");
		expect(file.url).toMatch(/\.jpg$/);
		expect(await readdir(uploadsDirectory)).toHaveLength(1);
	});

	it("links an uploaded avatar to the user", async () => {
		const addAvatar = vi.fn();
		const fileService = new FileService({
			fileRepository: createRepository(),
			uploadsDirectory,
			userService: { addAvatar } as never,
		});

		const file = await fileService.uploadAvatar(42, {
			buffer: Buffer.from("x"),
			contentType: ContentType.PNG,
			fileName: "avatar.png",
		});

		expect(addAvatar).toHaveBeenCalledWith(42, file.id);
	});
});
