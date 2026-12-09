// oxlint-disable no-magic-numbers

declare global {
	interface LayoutShiftAttribution {
		node: Node;
		previousRect: DOMRectReadOnly;
		currentRect: DOMRectReadOnly;
	}

	interface LayoutShift extends PerformanceEntry {
		entryType: 'layout-shift';
		value: number;
		hadRecentInput: boolean;
		lastInputType: DOMHighResTimeStamp;
		sources: readonly LayoutShiftAttribution[];
	}
}

// oxlint-disable-next-line vars-on-top no-var no-shadow
declare var LayoutShift: {
	prototype: LayoutShift,
	new (): LayoutShift
};

interface LongTask {
	startTime: number;
	duration: number;
}

type PageMetric = 'fcp' | 'lcp' | 'cls' | 'inp' | 'ttfb' | 'load' | 'tbt' | 'bytes' | 'req' | 'fps';

// TODO: add to document event map
class MetricEvent extends Event {
	metric: PageMetric;
	value: number;
	formattedValue: string;
	unit?: string;

	constructor(metric: PageMetric, value: number, formattedValue: string, unit?: string) {
		super(`--page-stat-${metric}`, {
			bubbles: true,
			cancelable: false,
			composed: false
		});

		this.metric = metric;
		this.value = value;
		this.formattedValue = formattedValue;
		this.unit = unit;
	}
}

export class PageMetricsObserver {
	static readonly #PREVIOUS_SHIFT_GAP_MS = 1000;
	static readonly #LAYOUT_SHIFT_THRESHOLD_MS = 5000;

	static #observers = new Set<PerformanceObserver>();
	static #longTasks = new Map<string, LongTask>();

	static #firstContentfulPaint = Infinity;
	static #metrics: Record<PageMetric, number> = {
		fcp: Infinity,
		lcp: Infinity,
		cls: 0,
		inp: Infinity,
		ttfb: Infinity,
		load: Infinity,
		tbt: 0,
		bytes: 0,
		req: 0,
		fps: 0
	};

	static get metrics() {
		return { ...PageMetricsObserver.#metrics };
	}

	static #addPerformanceObserver(
		options: PerformanceObserverInit,
		callback: (entryList: PerformanceObserverEntryList, obs: PerformanceObserver) => number,
		metric?: PageMetric,
		unit?: string
	) {
		if (!PerformanceObserver.supportedEntryTypes.includes(options.type ?? '')) {
			return;
		}

		const isUnitSupported = Intl.supportedValuesOf('unit').includes(unit ?? '');
		const formatter = new Intl.NumberFormat('en-CA', {
			maximumFractionDigits: 2,
			...(isUnitSupported ? { unitDisplay: 'narrow', style: 'unit', unit } : {})
		});

		const observer = new PerformanceObserver((entryList, obs) => {
			const result = callback(entryList, obs);

			if (metric) {
				PageMetricsObserver.#metrics[metric] = result;

				requestAnimationFrame(() => {
					document.dispatchEvent(new MetricEvent(metric, result, formatter.format(result), unit));
				});
			}
		});

		observer.observe(options);
		PageMetricsObserver.#observers.add(observer);
	}

	static #observeFirstContentfulPaint() {
		const options: PerformanceObserverInit = { type: 'paint', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			const fcp = entryList.getEntries().find(({ name }) => name === 'first-contentful-paint')?.startTime ?? Infinity;

			PageMetricsObserver.#firstContentfulPaint = fcp;

			return fcp;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'fcp', 'millisecond');
	}

	static #observeLargestContentfulPaint() {
		const options: PerformanceObserverInit = { type: 'largest-contentful-paint', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => entryList.getEntries().at(-1)?.startTime ?? -Infinity;

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'lcp', 'millisecond');
	}

	static #observeCumulativeLayoutShift() {
		const layoutShifts = new Map<string, Pick<LayoutShift, 'startTime' | 'value'>>();
		const options: PerformanceObserverInit = { type: 'layout-shift', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof LayoutShift);

			for (const entry of entries) {
				layoutShifts.set(`${entry.startTime}:${entry.value}`, {
					startTime: entry.startTime,
					value: entry.value
				});
			}

			const shifts = [...layoutShifts.values()].sort((first, second) => first.startTime - second.startTime);
			let maxSessionValue = 0;
			let sessionValue = 0;
			let sessionStart: number | undefined = undefined;
			let previousShiftTime = 0;

			for (const shift of shifts) {
				sessionStart ??= shift.startTime;

				const hasMoreThanPrevShiftGap = shift.startTime - previousShiftTime > PageMetricsObserver.#PREVIOUS_SHIFT_GAP_MS;
				const isOverThresholdFromStart = shift.startTime - sessionStart > PageMetricsObserver.#LAYOUT_SHIFT_THRESHOLD_MS;

				if (hasMoreThanPrevShiftGap || isOverThresholdFromStart) {
					sessionValue = shift.value;
				} else {
					sessionValue += shift.value;
				}

				maxSessionValue = Math.max(maxSessionValue, sessionValue);
				previousShiftTime = shift.startTime;
			}

			return maxSessionValue;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'cls');
	}

	static #observeInteraction() {
		const interactions = new Map<number, number>();
		const options: PerformanceObserverInit & { durationThreshold: number } = {
			type: 'event',
			buffered: true,
			durationThreshold: 16
		};
		const callback = (entryList: PerformanceObserverEntryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceEventTiming);
			for (const entry of entries) {
				interactions.set(
					entry.interactionId,
					Math.max(interactions.get(entry.interactionId) ?? 0, entry.duration)
				);
			}

			const sortedInteractions = [...interactions.values()].sort((first, second) => second - first);
			return sortedInteractions[Math.floor(sortedInteractions.length / 50)] ?? 0;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'inp', 'millisecond');
	}

	static #observeLongTasks() {
		const options: PerformanceObserverInit = { type: 'longtask', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			for (const { startTime, duration } of entryList.getEntries()) {
				PageMetricsObserver.#longTasks.set(`${startTime}:${duration}`, { startTime, duration });
			}

			return 0;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback);
	}

	static #observeResources() {
		let totalRequests = 0;
		const options: PerformanceObserverInit = { type: 'resource', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceResourceTiming);

			totalRequests += entries.length;

			return totalRequests;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'req');
	}

	static #observeBytesTransfered() {
		let totalBytesTransferred = 0;
		const options: PerformanceObserverInit = { type: 'resource', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceResourceTiming || entry instanceof PerformanceNavigationTiming);

			for (const entry of entries) {
				if (Number.isNaN(entry.transferSize)) {
					continue;
				}

				totalBytesTransferred += entry.transferSize;
			}

			return totalBytesTransferred / 1_048_576;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'bytes', 'megabyte');
	}

	static #observeTimeToFirstByte() {
		let timeToFirstByte = Infinity;
		const options: PerformanceObserverInit = { type: 'navigation', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceNavigationTiming);

			for (const entry of entries) {
				timeToFirstByte = Math.min(timeToFirstByte, entry.responseStart - entry.startTime);
			}

			return timeToFirstByte;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'ttfb', 'millisecond');
	}

	static #observeLoadTime() {
		let loadTime = Infinity;
		const options: PerformanceObserverInit = { type: 'navigation', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceNavigationTiming);

			for (const entry of entries) {
				loadTime = Math.min(loadTime, entry.loadEventEnd - entry.startTime);
			}

			return loadTime;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'load', 'millisecond');
	}

	static #observerTotalBlockingTime() {
		const options: PerformanceObserverInit = { type: 'navigation', buffered: true };
		const callback = (entryList: PerformanceObserverEntryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceNavigationTiming);

			let totalBlockingTime = 0;
			for (const entry of entries) {
				totalBlockingTime = Math.max(
					totalBlockingTime,
					[...PageMetricsObserver.#longTasks.values()].reduce((total, task) => {
						if (task.startTime < PageMetricsObserver.#firstContentfulPaint || task.startTime >= entry.loadEventEnd) {
							return total;
						}

						return total + Math.max(0, task.duration - 50);
					}, 0)
				);
			}

			return totalBlockingTime;
		};

		PageMetricsObserver.#addPerformanceObserver(options, callback, 'tbt');
	}

	static #measureFPS() {
		let frameCount = 0;

		let prevTime = performance.now();
		const loop = (time: DOMHighResTimeStamp) => {
			frameCount += 1;

			if (time > prevTime + 1000) {
				const fps = Math.round((frameCount * 1000) / (time - prevTime));

				document.dispatchEvent(new MetricEvent('fps', fps, `${fps}fps`, 'fps'));

				prevTime = time;
				frameCount = 0;
			}

			requestAnimationFrame(loop);
		};

		requestAnimationFrame(loop);
	}

	static #handlePrerenderingChange() {
		document.removeEventListener('prerenderingchange', PageMetricsObserver.#handlePrerenderingChange);
		PageMetricsObserver.initObservers();
	}

	static initObservers() {
		if (typeof PerformanceObserver === 'undefined') {
			return;
		}

		if ('prerendering' in document && document.prerendering) {
			document.addEventListener('prerenderingchange', PageMetricsObserver.#handlePrerenderingChange);
			return;
		}

		if (PageMetricsObserver.#observers.size) {
			return;
		}

		performance.setResourceTimingBufferSize(500);

		PageMetricsObserver.#observeFirstContentfulPaint();
		PageMetricsObserver.#observeLargestContentfulPaint();
		PageMetricsObserver.#observeCumulativeLayoutShift();
		PageMetricsObserver.#observeInteraction();
		PageMetricsObserver.#observeLongTasks();
		PageMetricsObserver.#observeResources();
		PageMetricsObserver.#observeBytesTransfered();
		PageMetricsObserver.#observerTotalBlockingTime();
		PageMetricsObserver.#observeTimeToFirstByte();
		PageMetricsObserver.#observeLoadTime();
		PageMetricsObserver.#measureFPS();
	}

	static removeObservers() {
		document.removeEventListener('prerenderingchange', PageMetricsObserver.#handlePrerenderingChange);
		PageMetricsObserver.#observers.forEach((observer) => observer.disconnect());
		PageMetricsObserver.#observers.clear();
	}
}
