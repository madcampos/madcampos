// oxlint-disable typescript/only-throw-error
import { STATUS_CODES } from '@mad-c/router';
import { env } from 'cloudflare:workers';
import { type StatusResponse, DEFAULT_HEADERS, ErrorResponse, generateVisitorId, parseRequestMetadata } from '../utils/index.ts';

interface VisitRecord {
	id: number;
	timestamp: string;
}

interface HitRecord {
	url: string;
	total_visitors: number;
	unique_visitors: number;
	updated_at: string;
}

interface CountResult {
	totalVisitors: number;
	uniqueVisitors: number;
}

interface AverageVisitRecord {
	average_visitors: number;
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

export async function getVisitorCount(request: Request) {
	try {
		const url = parseUrl(request);

		const { total_visitors = 0, unique_visitors = 0 } = (await env.Database.prepare(/* sql */ `
			SELECT
				total_visitors,
				unique_visitors
			FROM hit_counter
			WHERE url = ?
		`).bind(url).first<Pick<HitRecord, 'total_visitors' | 'unique_visitors'>>()) ?? {};

		return new Response(
			JSON.stringify(
				{
					url,
					totalVisitors: total_visitors,
					uniqueVisitors: unique_visitors
				} satisfies HitCountResponse
			),
			{
				status: STATUS_CODES.OKAY,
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

export async function getVisitorStats() {
	try {
		const [
			{ results: [mostVisited] } = { results: [{ url: '', total_visitors: 0, unique_visitors: 0 }] },
			{ results: [leastVisited] } = { results: [{ url: '', total_visitors: 0, unique_visitors: 0 }] },
			{ results: [{ average_visitors: averageVisitors, total_visitors: totalVisitors, unique_visitors: uniqueVisitors }] } = {
				results: [{ average_visitors: 0, total_visitors: 0, unique_visitors: 0 }]
			}
		] = await env.Database.batch<Pick<HitRecord, 'url' | 'total_visitors' | 'unique_visitors'> & AverageVisitRecord>([
			env.Database.prepare(/* sql */ `
				SELECT url, total_visitors, unique_visitors
				FROM hit_counter
				ORDER BY total_visitors DESC, url ASC
				LIMIT 1
			`),
			env.Database.prepare(/* sql */ `
				SELECT url, total_visitors, unique_visitors
				FROM hit_counter
				ORDER BY total_visitors ASC, url ASC
				LIMIT 1
			`),
			env.Database.prepare(/* sql */ `
				SELECT
					AVG(total_visitors) AS average_visitors,
					SUM(total_visitors) AS total_visitors,
					SUM(unique_visitors) AS unique_visitors
				FROM hit_counter
			`)
		]);

		const data: PageVisitStatsResponse = {
			mostVisitedPage: {
				url: mostVisited.url,
				totalVisitors: mostVisited.total_visitors,
				uniqueVisitors: mostVisited.unique_visitors
			},
			leastVisitedPage: {
				url: leastVisited.url,
				totalVisitors: leastVisited.total_visitors,
				uniqueVisitors: leastVisited.unique_visitors
			},
			averageVisitors,
			totalVisitors,
			uniqueVisitors
		};

		return new Response(
			JSON.stringify(data),
			{
				status: STATUS_CODES.OKAY,
				headers: {
					...DEFAULT_HEADERS,
					'Content-Type': 'application/json'
				}
			}
		);
	} catch (err) {
		console.error(err);

		return new ErrorResponse('Failed to process request.');
	}
}

export async function incrementVisitorCount(request: Request) {
	try {
		const url = parseUrl(request);
		const requestMetadata = parseRequestMetadata(request);
		const visitorId = await generateVisitorId(requestMetadata, url);

		let recentVisit: Pick<VisitRecord, 'id' | 'timestamp'> | null = null;
		if (!requestMetadata.isPrivacyEnabled && !requestMetadata.isInEU) {
			recentVisit = await env.Database.prepare(/* sql */ `
				SELECT id, timestamp
				FROM visitors
				WHERE
					id = ?
				ORDER BY timestamp DESC
				LIMIT 1
			`).bind(visitorId).first<Pick<VisitRecord, 'id' | 'timestamp'>>();

			const recentTimestamp = Temporal.Instant.from(recentVisit?.timestamp ?? new Date().toISOString());
			const tirtyMinutesAgo = Temporal.Now.instant().subtract({ minutes: 30 });
			const isRecentVisit = Temporal.Instant.compare(recentTimestamp, tirtyMinutesAgo) > 0;

			if (isRecentVisit) {
				throw new ErrorResponse(`Only one visit allowed every 30 minutes. Last visit: ${recentTimestamp}`, STATUS_CODES.CONFLICT);
			}
		}

		const results = await env.Database.batch([
			env.Database.prepare(/* sql */ `
				INSERT INTO visitors (id, timestamp)
				VALUES (?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', 'utc'))
				ON CONFLICT(id) DO UPDATE SET
					timestamp = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', 'utc')
			`).bind(visitorId),

			env.Database.prepare(/* sql */ `
				INSERT INTO hit_counter (url, total_visitors, unique_visitors)
				VALUES (?, 1, 1)
				ON CONFLICT(url) DO UPDATE SET
					total_visitors = total_visitors + 1,
					unique_visitors = unique_visitors + ?,
					updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', 'utc')
			`).bind(url, recentVisit ? 0 : 1)
		]);

		return new Response(
			JSON.stringify(
				{
					// oxlint-disable typescript/no-unnecessary-condition
					success: results.every(({ success }) => success),
					message: results.map(({ error }) => error).filter((error) => error).join(', ') || '+1'
					// oxlint-enable typescript/no-unnecessary-condition
				} satisfies StatusResponse
			),
			{
				status: STATUS_CODES.OKAY,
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
