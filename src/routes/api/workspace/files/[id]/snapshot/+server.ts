import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	getFileRow,
	isValidUUID,
} from '$lib/server/workspace/files';
import { createPaste, DEFAULT_EXPIRY_DAYS } from '$lib/server/db';
import { generateUniqueSlug } from '$lib/server/slug';
import { isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';
import { checkRateLimit } from '$lib/server/ratelimit';

export const POST: RequestHandler = async ({ params, request, url, platform, locals }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	const origin = request.headers.get('origin');
	const expectedOrigin = resolveAppOrigin(platform.env.APP_ORIGIN, url.origin);
	if (!origin || !isExpectedOrigin(origin, expectedOrigin)) {
		throw error(403, 'Cross-origin request rejected');
	}

	if (!locals.account) {
		throw error(401, 'Authentication required');
	}

	const { DB, CONTENT } = platform.env;
	const { id } = params;

	const snapshotLimit = await checkRateLimit(
		platform.caches.default,
		locals.account.id,
		'workspace-snapshot',
	);
	if (!snapshotLimit.allowed) {
		throw error(429, 'Too many snapshots');
	}

	if (!isValidUUID(id)) {
		throw error(400, 'Invalid file ID');
	}

	// Read current file metadata and R2 content
	const row = await getFileRow(DB, id, locals.account.id);
	if (!row || row.deleted_at !== null) {
		throw error(404, 'File not found');
	}

	const object = await CONTENT.get(row.r2_key);
	if (!object) {
		throw error(500, 'File content not found in storage');
	}

	const content = await object.text();

	// Create public paste (no legacy userId, not private)
	const pasteId = crypto.randomUUID();
	const slug = await generateUniqueSlug(DB);
	const expiresAt = Math.floor(Date.now() / 1000) + (DEFAULT_EXPIRY_DAYS * 86400);

	const paste = await createPaste(DB, CONTENT, {
		id: pasteId,
		slug,
		content,
		userId: undefined,
		isPrivate: false,
		expiresAt,
	});

	const baseUrl = expectedOrigin;

	return json({
		slug: paste.slug,
		url: `${baseUrl}/${paste.slug}`,
		rawUrl: `${baseUrl}/raw/${paste.slug}`,
		createdAt: new Date(paste.createdAt * 1000).toISOString(),
		expiresAt: new Date(expiresAt * 1000).toISOString(),
	}, { status: 201 });
};
