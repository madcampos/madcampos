// oxlint-disable no-magic-numbers
import { SiteSettings } from '../../js/settings.ts';

interface CountResult {
	totalVisitors: number;
	uniqueVisitors: number;
}

interface HitCountResponse extends CountResult {
	url: string;
}

interface PageVisitStatsResponse {
	mostVisitedPage: HitCountResponse | null;
	leastVisitedPage: HitCountResponse | null;
	averageVisitors: number;
	totalVisitors: number;
	uniqueVisitors: number;
}

const listFormat = new Intl.ListFormat('en-CA', { style: 'long', type: 'conjunction' });
const numberFormatter = new Intl.NumberFormat('en-CA', {
	roundingMode: 'halfCeil',
	roundingPriority: 'morePrecision',
	maximumSignificantDigits: 3,
	useGrouping: 'always'
});

function getSiteDate(date: Date): string {
	const now = new Date();
	let diffInMs = Math.abs(date.getTime() - now.getTime());

	const units: { label: Intl.RelativeTimeFormatUnit, ms: number }[] = [
		{ label: 'year', ms: 1000 * 60 * 60 * 24 * 365 },
		{ label: 'month', ms: 1000 * 60 * 60 * 24 * 30 },
		{ label: 'day', ms: 1000 * 60 * 60 * 24 }
	];

	const result: string[] = [];

	for (const { label, ms } of units) {
		const value = Math.floor(diffInMs / ms);

		if (value > 0) {
			result.push(new Intl.NumberFormat('en', { style: 'unit', unit: label, unitDisplay: 'long' }).format(value));
			diffInMs -= value * ms;
		}
	}

	if (result.length === 0) {
		return 'now';
	}

	return listFormat.format(result);
}

async function updateVisitorStats() {
	try {
		const url = new URL('/api/counter/stats/', SiteSettings.apiUrl).href;
		const response = await fetch(url);
		const results: PageVisitStatsResponse = await response.json();

		// oxlint-disable typescript/no-non-null-assertion
		document.querySelector<HTMLElement>('#total-visits-count')!.textContent = numberFormatter.format(results.totalVisitors);
		document.querySelector<HTMLDivElement>('#total-visits')!.hidden = false;

		document.querySelector<HTMLElement>('#total-unique-visits-count')!.textContent = numberFormatter.format(results.uniqueVisitors);
		document.querySelector<HTMLDivElement>('#total-unique-visits')!.hidden = false;

		document.querySelector<HTMLElement>('#average-visits-count')!.textContent = numberFormatter.format(results.averageVisitors);
		document.querySelector<HTMLDivElement>('#average-visits')!.hidden = false;

		if (results.mostVisitedPage) {
			document.querySelector<HTMLAnchorElement>('#most-visited-page-url')!.textContent = results.mostVisitedPage.url;
			document.querySelector<HTMLAnchorElement>('#most-visited-page-url')!.href = results.mostVisitedPage.url;

			const total = `Total: ${numberFormatter.format(results.mostVisitedPage.totalVisitors)}`;
			const unique = `Unique: ${numberFormatter.format(results.mostVisitedPage.uniqueVisitors)}`;
			document.querySelector<HTMLElement>('#most-visited-page-count')!.textContent = `(${total} / ${unique})`;
			document.querySelector<HTMLDivElement>('#most-visited-page')!.hidden = false;
		}

		if (results.leastVisitedPage) {
			document.querySelector<HTMLAnchorElement>('#least-visited-page-url')!.textContent = results.leastVisitedPage.url;
			document.querySelector<HTMLAnchorElement>('#least-visited-page-url')!.href = results.leastVisitedPage.url;

			const total = `Total: ${numberFormatter.format(results.leastVisitedPage.totalVisitors)}`;
			const unique = `Unique: ${numberFormatter.format(results.leastVisitedPage.uniqueVisitors)}`;
			document.querySelector<HTMLElement>('#least-visited-page-count')!.textContent = `(${total} / ${unique})`;
			document.querySelector<HTMLDivElement>('#least-visited-page')!.hidden = false;
		}
		// oxlint-enable typescript/no-non-null-assertion
	} catch (err) {
		console.error(err);
	}
}

if (SiteSettings.js !== 'disabled') {
	const siteDate = document.querySelector<HTMLTimeElement>('#site-date');
	const datetime = siteDate?.getAttribute('datetime');

	if (siteDate && datetime) {
		const date = new Date(datetime);
		siteDate.textContent = getSiteDate(date);
	}

	void updateVisitorStats();
}
