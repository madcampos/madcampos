// oxlint-disable no-magic-numbers
import styles from './counter.css?url';

interface HitCountResponse {
	totalVisitors: number;
	uniqueVisitors: number;
	url: string;
}

interface StatusResponse {
	success: boolean;
	message: string;
}

import { loadComponentCss } from '../../assets/js/custom-element.ts';
import { SiteSettings } from '../../assets/js/settings.ts';

const HIT_COUNTER_URL = new URL('/api/counter/', SiteSettings.apiUrl).href;

export class HitCounter extends HTMLElement implements CustomElement {
	readonly #MAX_LENGTH = 5;
	readonly #MAX_RETRIES = 3;
	// 1 hour
	readonly #MIN_CHECK_INTERVAL_SEC = 1000 * 60 * 60;

	#visitData: HitCountResponse = {
		url: document.location.pathname,
		totalVisitors: 0,
		uniqueVisitors: 0
	};
	#retryCount = 0;
	#updateCallbackRef?: NodeJS.Timeout | number = undefined;

	async #fetchVisits() {
		if (this.#retryCount <= this.#MAX_RETRIES) {
			try {
				const url = new URL(HIT_COUNTER_URL);

				url.searchParams.set('url', document.location.pathname);

				const response = await fetch(url);
				const json: HitCountResponse = await response.json();

				this.#visitData = json;
				this.#retryCount = 0;
			} catch (err) {
				console.error(err);

				this.#retryCount += 1;
			}
		}
	}

	async #checkVisitUpdates() {
		await this.#fetchVisits();
		this.render();

		clearTimeout(this.#updateCallbackRef);
		this.#updateCallbackRef = setTimeout(async () => this.#checkVisitUpdates(), this.#MIN_CHECK_INTERVAL_SEC);
	}

	async #fetchNewVisit() {
		try {
			const url = new URL(HIT_COUNTER_URL);

			url.searchParams.set('url', document.location.pathname);

			const response = await fetch(url, { method: 'PUT' });
			const json: StatusResponse = await response.json();

			if (!response.ok || !json.success) {
				// oxlint-disable-next-line typescript/no-unnecessary-condition
				throw new Error(json?.message ?? 'Request failed.');
			}

			localStorage.setItem(`visit-${document.location.pathname}`, new Date().toISOString());

			await this.#fetchVisits();
		} catch (err) {
			console.error(err);
		}
	}

	render() {
		// oxlint-disable-next-line typescript/no-misused-spread
		const textSpans = [...this.#visitData.totalVisitors.toString().padStart(this.#MAX_LENGTH, '0')]
			.slice(-this.#MAX_LENGTH)
			.map((num) => /* svg */ `<tspan>${num}</tspan>`)
			.join('');

		this.innerHTML = /* html */ `
			<small>Page Visitors</small>
			<svg viewBox="0 0 100 20" width="100" height="20" role="none">
				<text
					x="50%"
					y="60%"
					dominant-baseline="middle"
					text-anchor="middle"
					textLength="80%"
					lengthAdjust="spacingAndGlyphs"
					font-variant="tabular-nums"
				>${textSpans}</text>
			</svg>
		`;
	}

	async connectedCallback() {
		await loadComponentCss('hit-counter', styles);

		this.render();

		await this.#fetchNewVisit();
		await this.#checkVisitUpdates();
		this.render();
	}

	disconnectedCallback() {
		clearTimeout(this.#updateCallbackRef);
	}
}

if (SiteSettings.js !== 'disabled' && !customElements.get('hit-counter')) {
	customElements.define('hit-counter', HitCounter);
}
