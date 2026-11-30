import { readFileSync } from "node:fs";

import { Metrics } from "./metrics.module.js";

const getVersion = (): string => {
	try {
		// src/… and build/src/… both resolve to the backend package.json.
		const packageJson = JSON.parse(
			readFileSync(
				new URL("../../../../package.json", import.meta.url),
				"utf8",
			),
		) as { version?: string };

		return packageJson.version ?? "unknown";
	} catch {
		return "unknown";
	}
};

const metrics = new Metrics({
	prefix: "trackmates_",
	serviceName: "trackmates-backend",
	version: getVersion(),
});

export { metrics };
export { type Metrics } from "./metrics.module.js";
