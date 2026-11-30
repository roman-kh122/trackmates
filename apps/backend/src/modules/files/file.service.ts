import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ContentType, ExceptionMessage } from "~/libs/enums/enums.js";
import { HTTPCode } from "~/libs/modules/http/http.js";
import { type Service } from "~/libs/types/service.type.js";
import { type ValueOf } from "~/libs/types/types.js";
import { type FileRepository } from "~/modules/files/file.repository.js";
import { type UserService } from "~/modules/users/users.js";

import { FileEntity } from "./file.entity.js";
import { FileError } from "./libs/exceptions/exceptions.js";
import {
	type FileUploadResponseDto,
	type UploadedFile,
} from "./libs/types/types.js";

const UPLOADS_URL_PREFIX = "/uploads";

const contentTypeToExtension: Partial<
	Record<ValueOf<typeof ContentType>, string>
> = {
	[ContentType.JPEG]: "jpg",
	[ContentType.PNG]: "png",
};

type Constructor = {
	fileRepository: FileRepository;
	uploadsDirectory: string;
	userService: UserService;
};

class FileService implements Service {
	private fileRepository: FileRepository;
	private uploadsDirectory: string;
	private userService: UserService;

	public constructor({
		fileRepository,
		uploadsDirectory,
		userService,
	}: Constructor) {
		this.fileRepository = fileRepository;
		this.uploadsDirectory = uploadsDirectory;
		this.userService = userService;
	}

	private async upload(
		file: Buffer,
		contentType: ValueOf<typeof ContentType>,
	): Promise<string> {
		const extension = contentTypeToExtension[contentType];
		const fileName = extension
			? `${randomUUID()}.${extension}`
			: randomUUID();

		try {
			await mkdir(this.uploadsDirectory, { recursive: true });
			await writeFile(join(this.uploadsDirectory, fileName), file);
		} catch {
			throw new FileError({
				message: ExceptionMessage.UNKNOWN_ERROR,
				status: HTTPCode.INTERNAL_SERVER_ERROR,
			});
		}

		return `${UPLOADS_URL_PREFIX}/${fileName}`;
	}

	public async create(
		uploadedFile: UploadedFile,
	): Promise<FileUploadResponseDto> {
		const { buffer, contentType } = uploadedFile;
		const url = await this.upload(buffer, contentType);
		const file = await this.fileRepository.create(
			FileEntity.initializeNew({ contentType, url }),
		);

		return file.toObject();
	}

	public async delete(fileId: number): Promise<boolean> {
		const file = await this.fileRepository.find(fileId);

		if (!file) {
			throw new FileError({
				message: ExceptionMessage.FILE_NOT_FOUND,
				status: HTTPCode.NOT_FOUND,
			});
		}

		return await this.fileRepository.delete(fileId);
	}

	public async find(fileId: number): Promise<FileEntity> {
		const file = await this.fileRepository.find(fileId);

		if (!file) {
			throw new FileError({
				message: ExceptionMessage.FILE_NOT_FOUND,
				status: HTTPCode.NOT_FOUND,
			});
		}

		return file;
	}

	public async findAll(): Promise<{ items: FileEntity[] }> {
		const { items } = await this.fileRepository.findAll();

		return { items };
	}

	public async update(
		fileId: number,
		payload: Partial<FileEntity>,
	): Promise<FileEntity> {
		const file = await this.fileRepository.find(fileId);

		if (!file) {
			throw new FileError({
				message: ExceptionMessage.FILE_NOT_FOUND,
				status: HTTPCode.NOT_FOUND,
			});
		}

		return await this.fileRepository.update(fileId, payload);
	}

	public async uploadAvatar(
		userId: number,
		uploadedFile: UploadedFile,
	): Promise<FileUploadResponseDto> {
		const { buffer, contentType } = uploadedFile;
		const url = await this.upload(buffer, contentType);
		const file = await this.fileRepository.create(
			FileEntity.initializeNew({ contentType, url }),
		);
		const createdFile = file.toObject();
		await this.userService.addAvatar(userId, createdFile.id);

		return createdFile;
	}
}

export { FileService };
