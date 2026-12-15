import { loadComponentCss } from '../../assets/js/custom-element.ts';
import { SiteSettings } from '../../assets/js/settings.ts';
import styles from './page-stats.css?url';

export class StatsReport extends HTMLElement implements CustomElement {
	readonly #id = crypto.randomUUID();

	render() {
		const metrics = PageStats.formattedMetrics;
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
							<dd data-stat="fcp">${metrics.fcp}</dd>
						</div>
						<div>
							<dt><abbr title="Largest Contentful Paint">LCP</abbr></dt>
							<dd data-stat="lcp">${metrics.lcp}</dd>
						</div>
						<div>
							<dt><abbr title="Cumulative Layout Shift">CLS</abbr></dt>
							<dd data-stat="cls">${metrics.cls}</dd>
						</div>
						<div>
							<dt><abbr title="Interaction to Next Paint">INP</abbr></dt>
							<dd data-stat="inp">${metrics.inp}</dd>
						</div>
						<div>
							<dt><abbr title="Time To First Byte">TTFB</abbr></dt>
							<dd data-stat="ttfb">${metrics.ttfb}</dd>
						</div>
						<div>
							<dt>Load time</dt>
							<dd data-stat="load">${metrics.load}</dd>
						</div>
						<div>
							<dt><abbr title="Total Blocking Time">TBT</abbr></dt>
							<dd data-stat="tbt">${metrics.tbt}</dd>
						</div>
						<div>
							<dt>Transferred bytes</dt>
							<dd data-stat="bytes">${metrics.bytes}</dd>
						</div>
						<div>
							<dt>Requests</dt>
							<dd data-stat="req">${metrics.req}</dd>
						</div>
						<div>
							<dt><abbr title="Frames Per Second">FPS</abbr></dt>
							<dd data-stat="fps">${metrics.fps}</dd>
						</div>
					</dl>
				</dialog-content>
			</dialog>
		`;
	}

	handleEvent(event: Event) {
		if (!(event instanceof MetricEvent)) {
			return;
		}

		const stat = event.type.replace('--page-stat-', '');
		const statElement = this.querySelector(`[data-stat="${stat}"]`);
		if (statElement) {
			statElement.textContent = event.formattedValue;
		}
	}

	async connectedCallback() {
		if (typeof PerformanceObserver === 'undefined') {
			return;
		}

		await loadComponentCss('page-stats', styles);

		this.render();

		document.addEventListener('--page-stat-fcp', this);
		document.addEventListener('--page-stat-lcp', this);
		document.addEventListener('--page-stat-cls', this);
		document.addEventListener('--page-stat-inp', this);
		document.addEventListener('--page-stat-ttfb', this);
		document.addEventListener('--page-stat-load', this);
		document.addEventListener('--page-stat-tbt', this);
		document.addEventListener('--page-stat-bytes', this);
		document.addEventListener('--page-stat-req', this);
		document.addEventListener('--page-stat-fps', this);
	}

	disconnectedCallback() {
		document.removeEventListener('--page-stat-fcp', this);
		document.removeEventListener('--page-stat-lcp', this);
		document.removeEventListener('--page-stat-cls', this);
		document.removeEventListener('--page-stat-inp', this);
		document.removeEventListener('--page-stat-ttfb', this);
		document.removeEventListener('--page-stat-load', this);
		document.removeEventListener('--page-stat-tbt', this);
		document.removeEventListener('--page-stat-bytes', this);
		document.removeEventListener('--page-stat-req', this);
		document.removeEventListener('--page-stat-fps', this);
	}
}

if (SiteSettings.js !== 'disabled' && !customElements.get('page-stats')) {
	customElements.define('page-stats', StatsReport);
}
