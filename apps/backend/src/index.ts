import { logger } from "~/libs/modules/logger/logger.js";
import { serverApplication } from "~/libs/modules/server-application/server-application.js";

const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;

const shutdown = async (signal: string): Promise<void> => {
	logger.info(`Received ${signal}, shutting down gracefully…`);

	try {
		await serverApplication.close();
		await (
			globalThis as { __otelShutdown?: () => Promise<void> }
		).__otelShutdown?.();
	} finally {
		// process.exit lets --cpu-prof / --heap-prof / clinic write their results.
		process.exit(0);
	}
};

for (const signal of SHUTDOWN_SIGNALS) {
	process.once(signal, (receivedSignal) => {
		void shutdown(receivedSignal);
	});
}

// Windows has no POSIX signals for other processes, so process managers
// (PM2, the profiling script) ask the app to stop via an IPC message.
process.on("message", (message) => {
	if (message === "shutdown") {
		void shutdown("IPC shutdown message");
	}
});

await serverApplication.init();
