import { randomUUID } from "node:crypto";

const MAX_REQUEST_ID_LENGTH = 128;

/**
 * Takes the request id from the incoming `x-request-id` header (so that ids
 * from a proxy / client are preserved) or generates a new one.
 */
const getRequestId = (header: string | string[] | undefined): string => {
	const requestId = Array.isArray(header) ? header[0] : header;

	return requestId && requestId.length <= MAX_REQUEST_ID_LENGTH
		? requestId
		: randomUUID();
};

export { getRequestId };
