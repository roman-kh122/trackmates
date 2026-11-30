import {
	type EventLoopUtilization,
	monitorEventLoopDelay,
	performance,
	PerformanceObserver,
} from "node:perf_hooks";

import { type Logger } from "../logger/logger.js";
import { type RuntimeStats } from "./libs/types/types.js";

const BYTES_IN_MEGABYTE = 1024 * 1024;
const NANOSECONDS_IN_MILLISECOND = 1_000_000;
const MICROSECONDS_IN_MILLISECOND = 1000;
const PERCENT = 100;
const EVENT_LOOP_RESOLUTION_MS = 10;
const PERCENTILE_50 = 50;
const PERCENTILE_99 = 99;
const PRECISION = 2;
const SAMPLE_INTERVAL_MS = 1000;

type Constructor = {
	logger: Logger;
	logIntervalMs: number;
};

const round = (value: number): number => Number(value.toFixed(PRECISION));

const toMegabytes = (bytes: number): number => round(bytes / BYTES_IN_MEGABYTE);

const nanosecondsToMilliseconds = (value: number): number =>
	round(value / NANOSECONDS_IN_MILLISECOND);

/**
 * Collects process-level runtime statistics: CPU, memory, event loop delay
 * and utilization, garbage collection pauses.
 * Stats are sampled in fixed windows (1 s), `getStats` returns the latest
 * window, so reading the stats does not affect the measurement.
 */
class RuntimeMonitor {
	private eventLoopDelay: ReturnType<typeof monitorEventLoopDelay>;
	private gcCount = 0;
	private gcObserver: PerformanceObserver;
	private gcTotalPauseMs = 0;
	private lastCollectedAt: bigint;
	private lastCpuUsage: NodeJS.CpuUsage;
	private lastEventLoopUtilization: EventLoopUtilization;
	private latestStats: RuntimeStats;
	private logger: Logger;
	private logInterval: NodeJS.Timeout | null = null;
	private logIntervalMs: number;
	private sampleInterval: NodeJS.Timeout;

	public constructor({ logger, logIntervalMs }: Constructor) {
		this.logger = logger;
		this.logIntervalMs = logIntervalMs;

		this.eventLoopDelay = monitorEventLoopDelay({
			resolution: EVENT_LOOP_RESOLUTION_MS,
		});
		this.eventLoopDelay.enable();

		this.gcObserver = new PerformanceObserver((list) => {
			for (const entry of list.getEntries()) {
				this.gcCount += 1;
				this.gcTotalPauseMs += entry.duration;
			}
		});
		this.gcObserver.observe({ entryTypes: ["gc"] });

		this.lastCollectedAt = process.hrtime.bigint();
		this.lastCpuUsage = process.cpuUsage();
		this.lastEventLoopUtilization = performance.eventLoopUtilization();

		this.latestStats = this.collect();
		this.sampleInterval = setInterval(() => {
			this.latestStats = this.collect();
		}, SAMPLE_INTERVAL_MS);
		this.sampleInterval.unref();
	}

	public getStats(): RuntimeStats {
		return this.latestStats;
	}

	public start(): void {
		if (this.logIntervalMs <= 0 || this.logInterval) {
			return;
		}

		this.logInterval = setInterval(() => {
			this.logger.info("Runtime stats", { runtime: this.latestStats });
		}, this.logIntervalMs);
		this.logInterval.unref();
	}

	public stop(): void {
		if (this.logInterval) {
			clearInterval(this.logInterval);
			this.logInterval = null;
		}

		clearInterval(this.sampleInterval);
		this.eventLoopDelay.disable();
		this.gcObserver.disconnect();
	}

	private collect(): RuntimeStats {
		const now = process.hrtime.bigint();
		const intervalMs =
			Number(now - this.lastCollectedAt) / NANOSECONDS_IN_MILLISECOND;

		const cpuUsage = process.cpuUsage(this.lastCpuUsage);
		const cpuIntervalMicroseconds = intervalMs * MICROSECONDS_IN_MILLISECOND;
		const userPercent = (cpuUsage.user / cpuIntervalMicroseconds) * PERCENT;
		const systemPercent = (cpuUsage.system / cpuIntervalMicroseconds) * PERCENT;

		const eventLoopUtilization = performance.eventLoopUtilization(
			this.lastEventLoopUtilization,
		);

		const memory = process.memoryUsage();

		const stats: RuntimeStats = {
			cpu: {
				systemPercent: round(systemPercent),
				totalPercent: round(userPercent + systemPercent),
				userPercent: round(userPercent),
			},
			eventLoop: {
				delayMaxMs: nanosecondsToMilliseconds(this.eventLoopDelay.max),
				delayMeanMs: nanosecondsToMilliseconds(this.eventLoopDelay.mean),
				delayP50Ms: nanosecondsToMilliseconds(
					this.eventLoopDelay.percentile(PERCENTILE_50),
				),
				delayP99Ms: nanosecondsToMilliseconds(
					this.eventLoopDelay.percentile(PERCENTILE_99),
				),
				utilization: round(eventLoopUtilization.utilization),
			},
			gc: {
				count: this.gcCount,
				totalPauseMs: round(this.gcTotalPauseMs),
			},
			intervalMs: round(intervalMs),
			memory: {
				arrayBuffersMb: toMegabytes(memory.arrayBuffers),
				externalMb: toMegabytes(memory.external),
				heapTotalMb: toMegabytes(memory.heapTotal),
				heapUsedMb: toMegabytes(memory.heapUsed),
				rssMb: toMegabytes(memory.rss),
			},
			uptimeSeconds: round(process.uptime()),
		};

		this.lastCollectedAt = now;
		this.lastCpuUsage = process.cpuUsage();
		this.lastEventLoopUtilization = performance.eventLoopUtilization();
		this.eventLoopDelay.reset();
		this.gcCount = 0;
		this.gcTotalPauseMs = 0;

		return stats;
	}
}

export { RuntimeMonitor };
