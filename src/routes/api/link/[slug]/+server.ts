import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPasteBySlug, deletePaste } from '$lib/server/db';
import type { PasteResponse } from '$lib/types';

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
		// Would check auth here
		if (!locals.user || locals.user.id !== paste.userId) {
			throw error(403, 'This paste is private');
		}
	}

	const response: PasteResponse = {
		slug: paste.slug,
		content,
		sizeBytes: paste.sizeBytes,
		createdAt: new Date(paste.createdAt * 1000).toISOString(),
		isPrivate: paste.isPrivate,
		isOwner: locals.user?.id === paste.userId
	};

	return json(response, {
		headers: {
			'Cache-Control': paste.isPrivate ? 'private, no-store' : 'public, max-age=60, s-maxage=3600'
		}
	});
};

export const DELETE: RequestHandler = async ({ params, platform, locals }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	if (!locals.user) {
		throw error(401, 'Authentication required');
	}

	const { DB, CONTENT } = platform.env;
	const { slug } = params;

	const success = await deletePaste(DB, CONTENT, slug, locals.user.id);

	if (!success) {
		throw error(404, 'Paste not found or you are not the owner');
	}

	return new Response(null, { status: 204 });
};
