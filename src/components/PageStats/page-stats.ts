// oxlint-disable no-magic-numbers
import { SiteSettings } from '../../assets/js/settings.ts';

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

type PageStatMetric =
	| 'firstContentfulPaint'
	| 'largestContentfulPaint'
	| 'cumulativeLayoutShift'
	| 'interactionToNextPaint'
	| 'timeToFirstByte'
	| 'load'
	| 'totalBlockingTime';

export class PageStats extends HTMLElement implements CustomElement {
	static readonly #PREVIOUS_SHIFT_GAP_MS = 1000;
	static readonly #LAYOUT_SHIFT_THRESHOLD_MS = 5000;

	static #observers = new Set<PerformanceObserver>();
	static #layoutShifts = new Map<string, Pick<LayoutShift, 'startTime' | 'value'>>();
	static #interactions = new Map<number, number>();
	static #longTasks = new Map<string, LongTask>();

	static #metrics: Record<PageStatMetric, number> = {
		firstContentfulPaint: 0,
		largestContentfulPaint: 0,
		cumulativeLayoutShift: 0,
		interactionToNextPaint: 0,
		timeToFirstByte: 0,
		load: 0,
		totalBlockingTime: 0
	};

	static #addPerformanceObserver(options: PerformanceObserverInit, callback: PerformanceObserverCallback) {
		if (!PerformanceObserver.supportedEntryTypes.includes(options.type ?? '')) {
			return;
		}

		const observer = new PerformanceObserver(callback);

		observer.observe(options);
		PageStats.#observers.add(observer);
	}

	static #observeFirstContentfulPaint() {
		const options: PerformanceObserverInit = { type: 'paint', buffered: true };
		const callback: PerformanceObserverCallback = ({ getEntries }) => {
			const fcp = getEntries().find(({ name }) => name === 'first-contentful-paint');

			if (fcp) {
				PageStats.#metrics.firstContentfulPaint = fcp.startTime;
			}
		};

		PageStats.#addPerformanceObserver(options, callback);
	}

	static #observeLargestContentfulPaint() {
		const options: PerformanceObserverInit = { type: 'largest-contentful-paint', buffered: true };
		const callback: PerformanceObserverCallback = ({ getEntries }) => {
			const lcp = getEntries().at(-1);

			if (lcp) {
				PageStats.#metrics.largestContentfulPaint = lcp.startTime;
			}
		};

		PageStats.#addPerformanceObserver(options, callback);
	}

	static #getCumulativeLayoutShift() {
		const shifts = [...PageStats.#layoutShifts.values()].sort((first, second) => first.startTime - second.startTime);
		let maxSessionValue = 0;
		let sessionValue = 0;
		let sessionStart: number | undefined = undefined;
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
	}

	static #observeLayoutShift() {
		const options: PerformanceObserverInit = { type: 'layout-shift', buffered: true };
		const callback: PerformanceObserverCallback = ({ getEntries }) => {
			const entries = getEntries().filter((entry) => entry instanceof LayoutShift);
			for (const entry of entries) {
				PageStats.#layoutShifts.set(`${entry.startTime}:${entry.value}`, {
					startTime: entry.startTime,
					value: entry.value
				});
			}

			PageStats.#metrics.cumulativeLayoutShift = PageStats.#getCumulativeLayoutShift();
		};

		PageStats.#addPerformanceObserver(options, callback);
	}

	static #observeInteraction() {
		const options: PerformanceObserverInit & { durationThreshold: number } = {
			type: 'event',
			buffered: true,
			durationThreshold: 16
		};
		const callback: PerformanceObserverCallback = ({ getEntries }) => {
			const entries = getEntries().filter((entry) => entry instanceof PerformanceEventTiming);
			for (const entry of entries) {
				PageStats.#interactions.set(
					entry.interactionId,
					Math.max(PageStats.#interactions.get(entry.interactionId) ?? 0, entry.duration)
				);
			}

			const interactions = [...PageStats.#interactions.values()].sort((first, second) => second - first);
			PageStats.#metrics.interactionToNextPaint = interactions[Math.floor(interactions.length / 50)] ?? 0;
		};

		PageStats.#addPerformanceObserver(options, callback);
	}

	static #observeLongTasks() {
		const options: PerformanceObserverInit = { type: 'longtask', buffered: true };
		const callback: PerformanceObserverCallback = ({ getEntries }) => {
			for (const { startTime, duration } of getEntries()) {
				PageStats.#longTasks.set(`${startTime}:${duration}`, { startTime, duration });
			}
		};

		PageStats.#addPerformanceObserver(options, callback);
	}

	static #getTotalBlockingTime(startTime: number, endTime: number) {
		return [...PageStats.#longTasks.values()].reduce((total, task) => {
			if (task.startTime < startTime || task.startTime >= endTime) {
				return total;
			}

			return total + Math.max(0, task.duration - 50);
		}, 0);
	}

	static #observeNavigationTiming() {
		const options: PerformanceObserverInit = { type: 'navigation', buffered: true };
		const callback: PerformanceObserverCallback = ({ getEntries }) => {
			const navigationTiming = getEntries().find((entry) => entry instanceof PerformanceNavigationTiming);

			if (!navigationTiming) {
				return;
			}

			PageStats.#metrics.timeToFirstByte = navigationTiming.responseStart - navigationTiming.startTime;
			PageStats.#metrics.load = navigationTiming.loadEventEnd - navigationTiming.startTime;
			PageStats.#metrics.totalBlockingTime = PageStats.#getTotalBlockingTime(
				PageStats.#metrics.firstContentfulPaint,
				navigationTiming.loadEventEnd
			);
		};

		PageStats.#addPerformanceObserver(options, callback);
	}

	static get metrics() {
		return { ...PageStats.#metrics };
	}

	static initObservers() {
		// TODO: check for prerender and skip it
		// Ref: https://developer.mozilla.org/en-US/docs/Web/API/Document/prerendering

		if (typeof PerformanceObserver === 'undefined') {
			return;
		}

		if (PageStats.#observers.size) {
			return;
		}

		PageStats.#observeFirstContentfulPaint();
		PageStats.#observeLargestContentfulPaint();
		PageStats.#observeLayoutShift();
		PageStats.#observeInteraction();
		PageStats.#observeLongTasks();
		PageStats.#observeNavigationTiming();
	}

	static cleanupObservers() {
		PageStats.#observers.forEach((observer) => observer.disconnect());
		PageStats.#observers.clear();
	}

	// TODO: Implement component rendering
	// TODO: Split component and observers into different classes?
	// TODO: Implement rendering update
	// TODO: Init observers on page init
	// TODO: collect stats (check if it violates GDPR and other lwas)?

	connectedCallback() {
		PageStats.initObservers();
	}

	disconnectedCallback() {
		PageStats.cleanupObservers();
	}
}

if (SiteSettings.js !== 'disabled' && !customElements.get('page-stats')) {
	customElements.define('page-stats', PageStats);
}
