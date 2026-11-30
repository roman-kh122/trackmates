import { config } from "../config/config.js";
import { logger } from "../logger/logger.js";
import { RuntimeMonitor } from "./runtime-monitor.module.js";

const runtimeMonitor = new RuntimeMonitor({
	logger,
	logIntervalMs: config.ENV.OBSERVABILITY.RUNTIME_STATS_INTERVAL_MS,
});

export { runtimeMonitor };
export { type RuntimeStats } from "./libs/types/types.js";
export { type RuntimeMonitor } from "./runtime-monitor.module.js";
