import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPasteBySlug } from '$lib/server/db';

export const GET: RequestHandler = async ({ params, platform, locals }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	const { DB, CONTENT } = platform.env;
	const { slug } = params;

	const result = await getPasteBySlug(DB, CONTENT, slug);

	if (!result) {
		throw error(404, 'Paste not found');
	}

	const { paste, content } = result;

	// Check if paste is private
	if (paste.isPrivate) {
		if (!locals.user || locals.user.id !== paste.userId) {
			throw error(403, 'This paste is private');
		}
	}

	// Sanitize slug for Content-Disposition header to prevent header injection
	const safeSlug = slug.replace(/["\r\n\\]/g, '');

	return new Response(content, {
		headers: {
			'Content-Type': 'text/markdown; charset=utf-8',
			'Content-Disposition': `inline; filename="${safeSlug}.md"`,
			'Cache-Control': paste.isPrivate ? 'private, no-store' : 'public, max-age=3600'
		}
	});
};
