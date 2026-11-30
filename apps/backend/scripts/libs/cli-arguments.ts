/**
 * Validation of command line arguments of the dev scripts
 * (protection against path traversal and requests to arbitrary hosts).
 */
import { tmpdir } from "node:os";
import { isAbsolute, relative, resolve } from "node:path";

const REPOSITORY_ROOT = resolve(import.meta.dirname, "../../../..");
const ALLOWED_PATH_ROOTS = [REPOSITORY_ROOT, resolve(tmpdir())];
const LOCAL_HOSTS = new Set(["127.0.0.1", "[::1]", "localhost"]);
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const LABEL_PATTERN = /^[\w.-]{1,100}$/;

const isInside = (root: string, path: string): boolean => {
	const relativePath = relative(root, path);

	return (
		relativePath === "" ||
		(!relativePath.startsWith("..") && !isAbsolute(relativePath))
	);
};

/**
 * Resolves a path and allows only paths inside the repository or the OS temp directory.
 */
const resolveSafePath = (input: string): string => {
	const path = resolve(input);

	if (!ALLOWED_PATH_ROOTS.some((root) => isInside(root, path))) {
		throw new Error(
			`Path must be inside the repository or the temp directory: ${input}`,
		);
	}

	return path;
};

/**
 * Allows only safe file name labels (letters, digits, "_", "-", ".").
 */
const getSafeLabel = (label: string): string => {
	if (!LABEL_PATTERN.test(label) || label.startsWith(".")) {
		throw new Error(`Invalid label "${label}": use letters, digits, _ - .`);
	}

	return label;
};

/**
 * Load tests may target only a locally running backend.
 */
const getLocalUrl = (input: string): string => {
	const url = new URL(input);

	if (!ALLOWED_PROTOCOLS.has(url.protocol) || !LOCAL_HOSTS.has(url.hostname)) {
		throw new Error(`Only a local backend can be tested: ${input}`);
	}

	return url.origin;
};

export { getLocalUrl, getSafeLabel, resolveSafePath };
