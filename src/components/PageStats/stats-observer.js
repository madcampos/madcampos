// oxlint-disable no-magic-numbers

class MetricEvent extends Event {
	metric;
	value;
	formattedValue;
	unit;

	/**
	 * @param {PageMetric} metric
	 * @param {number} value
	 * @param {string} formattedValue
	 * @param {string} [unit]
	 */
	constructor(metric, value, formattedValue, unit) {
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

class PageStats {
	static #PREVIOUS_SHIFT_GAP_MS = 1000;
	static #LAYOUT_SHIFT_THRESHOLD_MS = 5000;

	/** @type {Set<PerformanceObserver>} */
	static #observers = new Set();
	/** @type {Map<string, LongTask>} */
	static #longTasks = new Map();

	static #firstContentfulPaint = Infinity;
	/** @type {Record<PageMetric, number>} */
	static #metrics = {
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
		return { ...PageStats.#metrics };
	}

	static get formattedMetrics() {
		return {
			fcp: PageStats.#formatValue(PageStats.#metrics.fcp, 'millisecond'),
			lcp: PageStats.#formatValue(PageStats.#metrics.lcp, 'millisecond'),
			cls: PageStats.#formatValue(PageStats.#metrics.fcp),
			inp: PageStats.#formatValue(PageStats.#metrics.inp, 'millisecond'),
			ttfb: PageStats.#formatValue(PageStats.#metrics.ttfb, 'millisecond'),
			load: PageStats.#formatValue(PageStats.#metrics.load, 'millisecond'),
			tbt: PageStats.#formatValue(PageStats.#metrics.tbt),
			bytes: PageStats.#formatValue(PageStats.#metrics.bytes, 'megabyte'),
			req: PageStats.#formatValue(PageStats.#metrics.req),
			fps: PageStats.#formatValue(PageStats.#metrics.fps, 'fps')
		};
	}

	/**
	 * @param {number} value
	 * @param {string} [unit]
	 */
	static #formatValue(value, unit) {
		const isUnitSupported = Intl.supportedValuesOf('unit').includes(unit ?? '');
		const formatter = new Intl.NumberFormat('en-CA', {
			maximumFractionDigits: 2,
			...(isUnitSupported ? { unitDisplay: 'narrow', style: 'unit', unit } : {})
		});

		return formatter.format(value);
	}

	/**
	 * @param {PerformanceObserverInit} options
	 * @param {(entryList: PerformanceObserverEntryList, obs: PerformanceObserver) => number} callback
	 * @param {PageMetric} [metric]
	 * @param {string} [unit]
	 */
	static #addPerformanceObserver(options, callback, metric, unit) {
		if (!PerformanceObserver.supportedEntryTypes.includes(options.type ?? '')) {
			return;
		}
		const observer = new PerformanceObserver((entryList, obs) => {
			const result = callback(entryList, obs);

			if (metric) {
				PageStats.#metrics[metric] = result;

				requestAnimationFrame(() => {
					document.dispatchEvent(new MetricEvent(metric, result, PageStats.#formatValue(result, unit)));
				});
			}
		});

		observer.observe(options);
		PageStats.#observers.add(observer);
	}

	static #observeFirstContentfulPaint() {
		/** @type {PerformanceObserverInit} */
		const options = { type: 'paint', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
			const fcp = entryList.getEntries().find(({ name }) => name === 'first-contentful-paint')?.startTime ?? Infinity;

			PageStats.#firstContentfulPaint = fcp;

			return fcp;
		};

		PageStats.#addPerformanceObserver(options, callback, 'fcp', 'millisecond');
	}

	static #observeLargestContentfulPaint() {
		/** @type {PerformanceObserverInit} */
		const options = { type: 'largest-contentful-paint', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => entryList.getEntries().at(-1)?.startTime ?? -Infinity;

		PageStats.#addPerformanceObserver(options, callback, 'lcp', 'millisecond');
	}

	static #observeCumulativeLayoutShift() {
		/** @type {Map<string, Pick<LayoutShift, 'startTime' | 'value'>>} */
		const layoutShifts = new Map();
		/** @type {PerformanceObserverInit} */
		const options = { type: 'layout-shift', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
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
			/** @type {number | undefined} */
			let sessionStart = undefined;
			let previousShiftTime = 0;

			for (const shift of shifts) {
				sessionStart ??= shift.startTime;

				const hasMoreThanPrevShiftGap = shift.startTime - previousShiftTime > PageStats.#PREVIOUS_SHIFT_GAP_MS;
				const isOverThresholdFromStart = shift.startTime - sessionStart > PageStats.#LAYOUT_SHIFT_THRESHOLD_MS;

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

		PageStats.#addPerformanceObserver(options, callback, 'cls');
	}

	static #observeInteraction() {
		/** @type {Map<number, number>} */
		const interactions = new Map();
		/** @type {PerformanceObserverInit & { durationThreshold: number }} */
		const options = {
			type: 'event',
			buffered: true,
			durationThreshold: 16
		};
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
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

		PageStats.#addPerformanceObserver(options, callback, 'inp', 'millisecond');
	}

	static #observeLongTasks() {
		/** @type {PerformanceObserverInit} */
		const options = { type: 'longtask', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
			for (const { startTime, duration } of entryList.getEntries()) {
				PageStats.#longTasks.set(`${startTime}:${duration}`, { startTime, duration });
			}

			return 0;
		};

		PageStats.#addPerformanceObserver(options, callback);
	}

	static #observeResources() {
		let totalRequests = 0;
		/** @type {PerformanceObserverInit} */
		const options = { type: 'resource', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceResourceTiming);

			totalRequests += entries.length;

			return totalRequests;
		};

		PageStats.#addPerformanceObserver(options, callback, 'req');
	}

	static #observeBytesTransfered() {
		let totalBytesTransferred = 0;
		/** @type {PerformanceObserverInit} */
		const options = { type: 'resource', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceResourceTiming || entry instanceof PerformanceNavigationTiming);

			for (const entry of entries) {
				if (Number.isNaN(entry.transferSize)) {
					continue;
				}

				totalBytesTransferred += entry.transferSize;
			}

			return totalBytesTransferred / 1_048_576;
		};

		PageStats.#addPerformanceObserver(options, callback, 'bytes', 'megabyte');
	}

	static #observeTimeToFirstByte() {
		let timeToFirstByte = Infinity;
		/** @type {PerformanceObserverInit} */
		const options = { type: 'navigation', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceNavigationTiming);

			for (const entry of entries) {
				timeToFirstByte = Math.min(timeToFirstByte, entry.responseStart - entry.startTime);
			}

			return timeToFirstByte;
		};

		PageStats.#addPerformanceObserver(options, callback, 'ttfb', 'millisecond');
	}

	static #observeLoadTime() {
		let loadTime = -Infinity;
		/** @type {PerformanceObserverInit} */
		const options = { type: 'navigation', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceNavigationTiming);

			for (const entry of entries) {
				loadTime = Math.max(loadTime, entry.duration);
			}

			return loadTime;
		};

		PageStats.#addPerformanceObserver(options, callback, 'load', 'millisecond');
	}

	static #observerTotalBlockingTime() {
		/** @type {PerformanceObserverInit} */
		const options = { type: 'navigation', buffered: true };
		const callback = (/** @type {PerformanceObserverEntryList} */ entryList) => {
			const entries = entryList.getEntries().filter((entry) => entry instanceof PerformanceNavigationTiming);

			let totalBlockingTime = 0;
			for (const entry of entries) {
				totalBlockingTime = Math.max(
					totalBlockingTime,
					[...PageStats.#longTasks.values()].reduce((total, task) => {
						if (task.startTime < PageStats.#firstContentfulPaint || task.startTime >= entry.loadEventEnd) {
							return total;
						}

						return total + Math.max(0, task.duration - 50);
					}, 0)
				);
			}

			return totalBlockingTime;
		};

		PageStats.#addPerformanceObserver(options, callback, 'tbt');
	}

	static #measureFPS() {
		let frameCount = 0;

		let prevTime = performance.now();
		const loop = (/** @type {DOMHighResTimeStamp} */ time) => {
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
		document.removeEventListener('prerenderingchange', PageStats.#handlePrerenderingChange);
		PageStats.initObservers();
	}

	static initObservers() {
		if (typeof PerformanceObserver === 'undefined') {
			return;
		}

		if ('prerendering' in document && document.prerendering) {
			document.addEventListener('prerenderingchange', PageStats.#handlePrerenderingChange);
			return;
		}

		if (PageStats.#observers.size) {
			return;
		}

		performance.setResourceTimingBufferSize(500);

		PageStats.#observeFirstContentfulPaint();
		PageStats.#observeLargestContentfulPaint();
		PageStats.#observeCumulativeLayoutShift();
		PageStats.#observeInteraction();
		PageStats.#observeLongTasks();
		PageStats.#observeResources();
		PageStats.#observeBytesTransfered();
		PageStats.#observerTotalBlockingTime();
		PageStats.#observeTimeToFirstByte();
		PageStats.#observeLoadTime();
		PageStats.#measureFPS();
	}

	static removeObservers() {
		document.removeEventListener('prerenderingchange', PageStats.#handlePrerenderingChange);
		PageStats.#observers.forEach((observer) => observer.disconnect());
		PageStats.#observers.clear();
	}
}

PageStats.initObservers();
