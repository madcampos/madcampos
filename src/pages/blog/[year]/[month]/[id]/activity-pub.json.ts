import type { APIRoute, GetStaticPathsResult } from 'astro';
import { inlineMarkdownStrip } from '../../../../../utils/markdown.js';
import { listAllPosts } from '../../../../../utils/post.js';

export const GET: APIRoute<Awaited<ReturnType<typeof listAllPosts>>[number]> = async ({ props, url: contextUrl }) => {
	const url = contextUrl.href;
	const { data } = props;
	const activity = {
		'@context': 'https://www.w3.org/ns/activitystreams',
		'id': url,
		'type': 'Note',
		'attributedTo': 'https://madcampos.dev/@madcampos',
		'published': data.createdAt.toISOString(),
		...(data.updatedAt ? { updated: data.updatedAt.toISOString() } : undefined),
		url,
		'name': inlineMarkdownStrip(data.title),
		'summary': inlineMarkdownStrip(data.summary),
		'content': await props.renderString(),
		'to': ['https://www.w3.org/ns/activitystreams#Public'],
		'cc': ['https://madcampos.dev/@madcampos/followers'],
		...(data.tags
			? {
				tag: data.tags.map((tag) => ({
					type: 'Hashtag',
					name: `#${tag}`
				}))
			}
			: undefined)
	};

	return new Response(JSON.stringify(activity), {
		status: 200,
		headers: {
			'Content-Type': 'application/activity+json; charset=UTF-8'
		}
	});
};

export async function getStaticPaths(): Promise<GetStaticPathsResult> {
	return (await listAllPosts()).map((post) => ({
		params: {
			year: post.year,
			month: post.month,
			day: post.day,
			id: post.id
		},
		props: post
	}));
}
