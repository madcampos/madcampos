import { PageMetricsObserver } from '../../components/PageStats/stats-observer.ts';

// INFO: init observers early to get the most of them.
PageMetricsObserver.initObservers();

// INFO: Make sure the browser blocks IAB
import '../../components/IabEscape/iab-escape.ts';

// INFO: Ensure search is loaded
import '../../components/Search/search.ts';
import { SiteSettings } from './settings.ts';

document.addEventListener('DOMContentLoaded', async () => {
	// Global functionality
	await Promise.allSettled([
		import('../../components/EmbeddedContentError/embedded-content-errors.ts'),
		import('../../components/JsNakedDay/js-naked-day.ts'),
		import('../../components/CssNakedDay/css-naked-day.ts'),
		import('../../components/Logo/logo.ts')
	]);

	// General custom elements
	await Promise.allSettled([
		import('../../components/OldStyleButtons/old-style-buttons.ts'),
		import('../../components/SiteSettings/site-settings.ts'),
		import('../../components/Counter/counter.ts')
	]);
});

// INFO: re-apply settings when using back/forward cache to avoid FOUC
window.addEventListener('pageshow', (evt) => {
	if (!evt.persisted) {
		return;
	}

	SiteSettings.initializeSettings();
});
