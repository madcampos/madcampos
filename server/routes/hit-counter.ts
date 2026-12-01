// oxlint-disable typescript/only-throw-error no-console
import { env } from 'cloudflare:workers';
import { type StatusResponse, DEFAULT_HEADERS, ErrorResponse, generateVisitorId, parseRequestMetadata, STATUS_CONFLICT, STATUS_OK } from '../utils/index.ts';

const MIN_HIT_RESULTS = 2;
const TOTAL_HIT_RESULTS = 10;

interface VisitRecord {
	id: number;
	timestamp: string;
}

interface HitRecord {
	url: string;
	total_visitors: number;
	unique_visitors: number;
	updated_at: string;
	last_visits: string[];
	average_visit_time: number;
}

interface CountResult {
	totalVisitors: number;
	uniqueVisitors: number;
}

interface HitCountResponse extends CountResult {
	url: string;
	visitTimeAvgInSec: number;
}

function parseUrl(request: Request) {
	const urlPath = new URL(request.url).searchParams.get('url');

	if (!urlPath) {
		throw new ErrorResponse('Missing "url" parameter.');
	}

	const decodedPath = decodeURIComponent(urlPath);
	const normalizedPath = decodedPath.endsWith('/') ? decodedPath : `${decodedPath}/`;

	if (!URL.canParse(normalizedPath, request.url)) {
		throw new ErrorResponse('Invalid "url" parameter');
	}

	const requestUrl = new URL(request.url);
	const parsedUrl = new URL(normalizedPath, requestUrl);

	if (requestUrl.host !== parsedUrl.host && env.NODE_ENV === 'production') {
		throw new ErrorResponse('Invalid host for "url" parameter');
	}

	if (parsedUrl.pathname.startsWith(requestUrl.pathname)) {
		throw new ErrorResponse('Invalid path for "url" parameter');
	}

	return normalizedPath;
}

// TODO: update logic/move to DB
function calculateAverageVisitTime(recentHits: string[]) {
	let visitTimeAvgInSec = 0;

	// oxlint-disable-next-line typescript/no-unnecessary-condition
	if (recentHits && recentHits.length >= MIN_HIT_RESULTS) {
		const timestamps = recentHits.map((result) => new Date(result)).reverse();
		const intervals: number[] = [];

		for (let i = 1; i < timestamps.length; i++) {
			const curTime = timestamps[i]?.getTime() ?? 0;
			const prevTime = timestamps[i - 1]?.getTime() ?? 0;

			intervals.push(curTime - prevTime);
		}

		const avgMs = intervals.reduce((first, last) => first + last, 0) / intervals.length;
		// oxlint-disable-next-line no-magic-numbers
		visitTimeAvgInSec = Math.round(avgMs / 1000);
	}

	return visitTimeAvgInSec;
}

export async function getVisitorCount(request: Request) {
	try {
		const url = parseUrl(request);

		const { total_visitors = 0, unique_visitors = 0, average_visit_time = 0 } = (await env.Database.prepare(/* sql */ `
			SELECT
				total_visitors,
				unique_visitors,
				average_visit_time
			FROM hit_counter
			WHERE url = ?
		`).bind(url).first<Pick<HitRecord, 'total_visitors' | 'unique_visitors' | 'average_visit_time'>>()) ?? {};

		return new Response(
			JSON.stringify(
				{
					url,
					totalVisitors: total_visitors,
					uniqueVisitors: unique_visitors,
					visitTimeAvgInSec: average_visit_time
				} satisfies HitCountResponse
			),
			{
				status: STATUS_OK,
				headers: {
					...DEFAULT_HEADERS,
					'Content-Type': 'application/json'
				}
			}
		);
	} catch (err) {
		if (err instanceof ErrorResponse) {
			return err;
		}

		console.error(err);

		return new ErrorResponse('Failed to process request.');
	}
}

export async function incrementVisitorCount(request: Request) {
	try {
		const url = parseUrl(request);
		const requestMetadata = parseRequestMetadata(request);
		// TODO: change to hash with url
		const visitorId = await generateVisitorId(requestMetadata);

		const recentVisit = await env.Database.prepare(/* sql */ `
			SELECT id, timestamp
			FROM visits
			WHERE
				id = ?
				AND timestamp > (datetime('now', '-30 minutes', 'utc'))
			ORDER BY timestamp DESC
			LIMIT 1
		`).bind(url, visitorId).first<Pick<VisitRecord, 'id' | 'timestamp'>>();

		if (recentVisit) {
			console.error({ visitorId, status: 'multiple hits' });
			return new ErrorResponse(`Only one visit allowed every 30 minutes. Last visit: ${recentVisit.timestamp}`, STATUS_CONFLICT);
		}

		const results = await env.Database.batch([
			env.Database.prepare(/* sql */ `
				INSERT INTO visits (id, timestamp)
				VALUES (?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', 'utc'))
				ON CONFLICT(id) DO UPDATE SET
					timestamp = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', 'utc')
			`).bind(visitorId),

			// TODO: add averaage count
			env.Database.prepare(/* sql */ `
				INSERT INTO hit_counter (url, total_visitors, unique_visitors)
				VALUES (?, 1, 1)
				ON CONFLICT(url) DO UPDATE SET
					total_visitors = total_visitors + 1,
					unique_visitors = unique_visitors + ?,
					updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', 'utc')
			`).bind(url, recentVisit ? 0 : 1)
		]);

		console.log({ visitorId, status: 'new hit' });

		return new Response(
			JSON.stringify(
				{
					// oxlint-disable-next-line typescript/no-unnecessary-condition
					success: results.every(({ success }) => success),
					message: results.map(({ error }) => error).join(', ') || '+1'
				} satisfies StatusResponse
			),
			{
				status: STATUS_OK,
				headers: {
					...DEFAULT_HEADERS,
					'Content-Type': 'application/json'
				}
			}
		);
	} catch (err) {
		if (err instanceof ErrorResponse) {
			return err;
		}

		console.error(err);

		return new ErrorResponse('Failed to process request.');
	}
}
