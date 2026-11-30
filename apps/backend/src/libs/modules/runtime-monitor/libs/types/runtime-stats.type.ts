type RuntimeStats = {
	cpu: {
		systemPercent: number;
		totalPercent: number;
		userPercent: number;
	};
	eventLoop: {
		delayMaxMs: number;
		delayMeanMs: number;
		delayP50Ms: number;
		delayP99Ms: number;
		utilization: number;
	};
	gc: {
		count: number;
		totalPauseMs: number;
	};
	intervalMs: number;
	memory: {
		arrayBuffersMb: number;
		externalMb: number;
		heapTotalMb: number;
		heapUsedMb: number;
		rssMb: number;
	};
	uptimeSeconds: number;
};

export { type RuntimeStats };
