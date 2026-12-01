import { Router } from './router.ts';
import { getMessages, sendMessage } from './routes/guestbook.ts';
import { getVisitorCount, incrementVisitorCount } from './routes/hit-counter.ts';
import { simpleOptionsResponse } from './utils/index.ts';

// TODO: use mad-c/router
const router = new Router({
	routes: {
		'OPTIONS /api/counter/': simpleOptionsResponse,
		'GET /api/counter/': getVisitorCount,
		'PUT /api/counter/': incrementVisitorCount,

		'OPTIONS /api/guestbook/': simpleOptionsResponse,
		'OPTIONS /api/guestbook/:page?': simpleOptionsResponse,
		'GET /api/guestbook/': getMessages,
		'GET /api/guestbook/:page?': getMessages,
		'POST /api/guestbook/': sendMessage
	}
});

// oxlint-disable-next-line import/no-default-export
export default router satisfies ExportedHandler<Env>;
