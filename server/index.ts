import { Router } from '@mad-c/router';
import { getMessages, sendMessage } from './routes/guestbook.ts';
import { getVisitorCount, getVisitorStats, incrementVisitorCount } from './routes/hit-counter.ts';
import { simpleOptionsResponse } from './utils/index.ts';

const router = new Router({
	routes: [
		{ method: 'OPTIONS', route: '/api/counter/', handler: simpleOptionsResponse },
		{ method: 'OPTIONS', route: '/api/counter/stats/', handler: simpleOptionsResponse },
		{ method: 'GET', route: '/api/counter/stats/', handler: getVisitorStats },
		{ method: 'GET', route: '/api/counter/', handler: getVisitorCount },
		{ method: 'PUT', route: '/api/counter/', handler: incrementVisitorCount },

		{ method: 'OPTIONS', route: '/api/guestbook/', handler: simpleOptionsResponse },
		{ method: 'OPTIONS', route: '/api/guestbook/:page?', handler: simpleOptionsResponse },
		{ method: 'GET', route: '/api/guestbook/', handler: getMessages },
		{ method: 'GET', route: '/api/guestbook/:page?', handler: getMessages },
		{ method: 'POST', route: '/api/guestbook/', handler: sendMessage }
	]
});

// oxlint-disable-next-line import/no-default-export
export default router;
