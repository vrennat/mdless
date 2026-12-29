import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getUserPastes } from '$lib/server/db';
import type { UserPastesResponse } from '$lib/types';

export const GET: RequestHandler = async ({ url, platform, locals }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	if (!locals.user) {
		throw error(401, 'Authentication required');
	}

	const { DB } = platform.env;

	const page = parseInt(url.searchParams.get('page') || '1', 10);
	const limit = Math.min(parseInt(url.searchParams.get('limit') || '20', 10), 100);

	const { pastes, total } = await getUserPastes(DB, locals.user.id, page, limit);

	const response: UserPastesResponse = {
		pastes: pastes.map((paste) => ({
			slug: paste.slug,
			sizeBytes: paste.sizeBytes,
			isPrivate: paste.isPrivate,
			createdAt: new Date(paste.createdAt * 1000).toISOString()
		})),
		pagination: {
			page,
			limit,
			total,
			hasMore: page * limit < total
		}
	};

	return json(response);
};
