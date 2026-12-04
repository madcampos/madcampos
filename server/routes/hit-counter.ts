// oxlint-disable typescript/only-throw-error no-console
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

interface HitCountResponse extends CountResult {
	url: string;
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
				console.error({ visitorId, status: 'multiple hits' });
				return new ErrorResponse(`Only one visit allowed every 30 minutes. Last visit: ${recentTimestamp}`, STATUS_CODES.CONFLICT);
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
