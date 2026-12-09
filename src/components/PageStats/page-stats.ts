import { loadComponentCss } from '../../assets/js/custom-element.ts';
import { SiteSettings } from '../../assets/js/settings.ts';
import styles from './page-stats.css?url';

export class PageStats extends HTMLElement implements CustomElement {
	readonly #id = crypto.randomUUID();

	render() {
		this.innerHTML = /* html */ `
			<button
				type="button"
				popovertarget="page-stats-dialog-${this.#id}"
			>
				<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" data-icon>
					<use href="#page-stats-icon" width="24" height="24" />
				</svg>
				<span>Page Statistics</span>
			</button>
			<dialog
				id="page-stats-dialog-${this.#id}"
				aria-labelledby="page-stats-title-${this.#id}"
				popover="hint"
			>
				<header>
					<h2 id="page-stats-title-${this.#id}" data-ignore-toc>Page statistics</h2>
					<button
						type="button"
						popovertarget="page-stats-dialog-${this.#id}"
						popovertargetaction="hide"
					>
						<sr-only>Close Page Statistics</sr-only>
						<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" data-icon>
							<use href="#page-stats-icon-close" width="24" height="24" />
						</svg>
					</button>

				</header>
				<dialog-content>
					<dl>
						<div>
							<dt><abbr title="First Contentful Paint">FCP</abbr></dt>
							<dd data-metric="firstContentfulPaint">&mdash;</dd>
						</div>
						<div>
							<dt><abbr title="Largest Contentful Paint">LCP</abbr></dt>
							<dd data-metric="largestContentfulPaint">&mdash;</dd>
						</div>
						<div>
							<dt><abbr title="Cumulative Layout Shift">CLS</abbr></dt>
							<dd data-metric="cumulativeLayoutShift">&mdash;</dd>
						</div>
						<div>
							<dt><abbr title="Interaction to Next Paint">INP</abbr></dt>
							<dd data-metric="interactionToNextPaint">&mdash;</dd>
						</div>
						<div>
							<dt><abbr title="Time To First Byte">TTFB</abbr></dt>
							<dd data-metric="timeToFirstByte">&mdash;</dd>
						</div>
						<div>
							<dt>Load time</dt>
							<dd data-metric="loadTime">&mdash;</dd>
						</div>
						<div>
							<dt><abbr title="Total Blocking Time">TBT</abbr></dt>
							<dd data-metric="totalBlockingTime">&mdash;</dd>
						</div>
						<div>
							<dt>Transferred bytes</dt>
							<dd data-metric="totalBytesTransferred">&mdash;</dd>
						</div>
						<div>
							<dt>Requests</dt>
							<dd data-metric="totalRequests">&mdash;</dd>
						</div>
						<div>
							<dt><abbr title="Frames Per Second">FPS</abbr></dt>
							<dd data-metric="fps">&mdash;</dd>
						</div>
					</dl>
				</dialog-content>
			</dialog>
		`;
	}

	handleEvent(event: Event) {
		// TODO: handle events
	}

	async connectedCallback() {
		if (typeof PerformanceObserver === 'undefined') {
			return;
		}

		await loadComponentCss('page-stats', styles);

		this.render();

		// TODO: init listeners
	}

	disconnectedCallback() {
		// TODO: remove listeners
	}
}

if (SiteSettings.js !== 'disabled' && !customElements.get('page-stats')) {
	customElements.define('page-stats', PageStats);
}
