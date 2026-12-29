import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listFiles } from '$lib/server/workspace/files';

export const GET: RequestHandler = async ({ platform, locals }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	if (!locals.account) {
		throw error(401, 'Authentication required');
	}

	const { DB } = platform.env;
	const files = await listFiles(DB, locals.account.id);

	return json(files);
};
