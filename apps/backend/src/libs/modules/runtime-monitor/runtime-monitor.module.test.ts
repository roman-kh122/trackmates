import { afterEach, describe, expect, it, vi } from "vitest";

import { type Logger } from "../logger/logger.js";
import { RuntimeMonitor } from "./runtime-monitor.module.js";

const createLogger = (): Logger => ({
	debug: vi.fn(),
	error: vi.fn(),
	info: vi.fn(),
	warn: vi.fn(),
});

describe("RuntimeMonitor", () => {
	let monitor: RuntimeMonitor | null = null;

	afterEach(() => {
		monitor?.stop();
		vi.useRealTimers();
	});

	it("returns process statistics right after creation", () => {
		monitor = new RuntimeMonitor({ logger: createLogger(), logIntervalMs: 0 });

		const stats = monitor.getStats();

		expect(stats.memory.rssMb).toBeGreaterThan(0);
		expect(stats.memory.heapUsedMb).toBeGreaterThan(0);
		expect(stats.cpu.totalPercent).toBeGreaterThanOrEqual(0);
		expect(stats.eventLoop.utilization).toBeGreaterThanOrEqual(0);
		expect(stats.eventLoop.utilization).toBeLessThanOrEqual(1);
		expect(stats.gc.count).toBeGreaterThanOrEqual(0);
	});

	it("does not reset the measurement window when stats are read", () => {
		monitor = new RuntimeMonitor({ logger: createLogger(), logIntervalMs: 0 });

		expect(monitor.getStats()).toBe(monitor.getStats());
	});

	it("logs stats periodically when the interval is configured", () => {
		vi.useFakeTimers();
		const logger = createLogger();
		monitor = new RuntimeMonitor({ logger, logIntervalMs: 1000 });

		monitor.start();
		vi.advanceTimersByTime(3000);

		expect(logger.info).toHaveBeenCalledTimes(3);
		expect(logger.info).toHaveBeenCalledWith(
			"Runtime stats",
			expect.objectContaining({ runtime: expect.any(Object) as unknown }),
		);
	});

	it("does not log when the interval is 0", () => {
		vi.useFakeTimers();
		const logger = createLogger();
		monitor = new RuntimeMonitor({ logger, logIntervalMs: 0 });

		monitor.start();
		vi.advanceTimersByTime(5000);

		expect(logger.info).not.toHaveBeenCalled();
	});
});
