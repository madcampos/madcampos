// oxlint-disable typescript/only-throw-error
import { STATUS_CODES } from '@mad-c/router';
import { env } from 'cloudflare:workers';

export const blockedCountryList = ['IL'];

export const DEFAULT_HEADERS = {
	'Access-Control-Allow-Origin': env.NODE_ENV === 'production' ? 'https://madcampos.dev' : '*',
	'Access-Control-Allow-Methods': 'OPTIONS, GET, PUT',
	'Access-Control-Allow-Headers': '*',
	'Access-Control-Expose-Headers': '*',
	'Access-Control-Max-Age': '86400'
};

export interface PaginatedResponse<T = unknown> {
	/** array containing the page’s slice of data that you passed to the paginate() function */
	data: T[];
	/** metadata */
	/** the count of the first item on the page, starting from 0 */
	start: number;
	/** the count of the last item on the page, starting from 0 */
	end: number;
	/** total number of results */
	total: number;
	/** the current page number, starting from 1 */
	currentPage: number;
	/** number of items per page (default: 10) */
	size: number;
	/** number of last page */
	lastPage: number;
	url: {
		/** url of the current page */
		current: string,
		/** url of the previous page (if there is one) */
		prev?: string,
		/** url of the next page (if there is one) */
		next?: string,
		/** url of the first page (if the current page is not the first page) */
		first?: string,
		/** url of the last page (if the current page in not the last page) */
		last?: string
	};
}

export interface StatusResponse {
	success: boolean;
	message: string;
}

export class ErrorResponse extends Response {
	constructor(message: string, status: number = STATUS_CODES.BAD_REQUEST) {
		super(
			JSON.stringify(
				{
					success: false,
					message
				} satisfies StatusResponse
			),
			{
				status,
				headers: {
					...DEFAULT_HEADERS,
					'Content-Type': 'application/json'
				}
			}
		);

		console.error({ error: true, message });
	}
}

export interface RequestMetadata {
	country: Iso3166Alpha2Code | 'T1';
	userAgent: string;
	ipAddress: string;
	accept: string;
	acceptLanguage: string;
	acceptEncoding: string;
	isPrivacyEnabled: boolean;
	isInEU: boolean;
}

function getUserIp(request: Request) {
	const connectingIp = request.headers.get('CF-Connecting-IP');
	const forwarded = request.headers.get('X-Forwarded-For');
	const realIp = request.headers.get('X-Real-IP');
	const devIp = env.NODE_ENV !== 'production' ? '0.0.0.0' : null;

	// oxlint-disable-next-line typescript/prefer-nullish-coalescing
	return connectingIp || forwarded?.split(',')[0] || realIp || devIp;
}

function getUserAgent(request: Request) {
	return request.headers.get('User-Agent');
}

function getUserCountry(request: Request) {
	// oxlint-disable-next-line typescript/consistent-type-assertions typescript/no-unsafe-type-assertion
	return request.cf?.country as Iso3166Alpha2Code | 'T1' | null;
}

export function parseRequestMetadata(request: Request) {
	const country = getUserCountry(request);
	const ipAddress = getUserIp(request);
	const userAgent = getUserAgent(request);

	if (!country || !userAgent || !ipAddress) {
		throw new ErrorResponse('Annonymus request are not allowed.');
	}

	if (blockedCountryList.includes(country)) {
		throw new ErrorResponse('Blocked country');
	}

	const accept = request.headers.get('Accept');
	const acceptLanguage = request.headers.get('Accept-Language');
	const acceptEncoding = request.headers.get('Accept-Encoding');
	const isPrivacyEnabled = request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1';
	const isInEU = request.cf?.isEUCountry === '1';

	if (!accept || !acceptEncoding || !acceptLanguage) {
		throw new ErrorResponse('Non browser requests are not allowed.');
	}

	return {
		country,
		userAgent,
		ipAddress,
		accept,
		acceptEncoding,
		acceptLanguage,
		isPrivacyEnabled,
		isInEU
	} satisfies RequestMetadata;
}

export async function generateVisitorId({
	accept,
	acceptEncoding,
	acceptLanguage,
	country,
	ipAddress
}: RequestMetadata, url?: string) {
	const data = JSON.stringify({
		country,
		ipAddress,
		accept,
		acceptLanguage,
		acceptEncoding,
		url
	});
	const encoder = new TextEncoder();
	const dataBuffer = encoder.encode(data);
	const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);

	return new Uint8Array(hashBuffer).toHex();
}

export function simpleOptionsResponse() {
	return new Response(null, { status: STATUS_CODES.OKAY, headers: DEFAULT_HEADERS });
}
