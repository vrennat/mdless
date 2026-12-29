import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteExpiredPastes } from '$lib/server/db';

export const POST: RequestHandler = async ({ request, platform }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	const { DB, CONTENT } = platform.env;
	const secret = platform.env.CLEANUP_SECRET;

	if (!secret) {
		throw error(503, 'Cleanup not configured');
	}

	const authHeader = request.headers.get('Authorization');
	if (authHeader !== `Bearer ${secret}`) {
		throw error(401, 'Unauthorized');
	}

	const deleted = await deleteExpiredPastes(DB, CONTENT);

	return json({
		deleted,
		timestamp: new Date().toISOString()
	});
};
