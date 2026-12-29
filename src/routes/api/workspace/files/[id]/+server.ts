import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	getFileRow,
	getFileWithContent,
	createFile,
	updateFile,
	deleteFile,
	ConflictError,
	isValidUUID,
	isValidFileName,
	isValidBaseVersion,
	MAX_CONTENT_SIZE,
} from '$lib/server/workspace/files';
import type { WorkspaceFilePutRequest } from '$lib/workspace/types';
import { isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';

export const GET: RequestHandler = async ({ params, platform, locals }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	if (!locals.account) {
		throw error(401, 'Authentication required');
	}

	const { DB, CONTENT } = platform.env;
	const { id } = params;

	if (!isValidUUID(id)) {
		throw error(400, 'Invalid file ID');
	}

	const file = await getFileWithContent(DB, CONTENT, id, locals.account.id);
	if (!file) {
		throw error(404, 'File not found');
	}

	return json(file);
};

export const PUT: RequestHandler = async ({ params, request, url, platform, locals }) => {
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

	if (!isValidUUID(id)) {
		throw error(400, 'Invalid file ID');
	}

	let body: WorkspaceFilePutRequest;
	try {
		body = await request.json();
	} catch {
		throw error(400, 'Invalid JSON body');
	}

	if (!body.name || typeof body.name !== 'string') {
		throw error(400, 'name is required and must be a string');
	}
	if (!isValidFileName(body.name)) {
		throw error(400, 'name must be 1-120 characters with no path separators or control characters');
	}

	if (typeof body.content !== 'string') {
		throw error(400, 'content must be a string');
	}

	const contentSize = new TextEncoder().encode(body.content).length;
	if (contentSize > MAX_CONTENT_SIZE) {
		throw error(400, `content exceeds maximum size of ${MAX_CONTENT_SIZE / (1024 * 1024)} MiB`);
	}

	if (!isValidBaseVersion(body.baseVersion)) {
		throw error(400, 'baseVersion must be a non-negative integer');
	}

	const deleted = body.deleted === true;

	// Check if file exists to determine create vs update
	const existingRow = await getFileRow(DB, id, locals.account.id);

	if (!existingRow && body.baseVersion !== 0) {
		throw error(409, 'File does not exist on server');
	}

	if (deleted) {
		// Soft delete
		const result = await deleteFile(DB, CONTENT, id, locals.account.id, body.baseVersion);
		if (!result.success) {
			if (result.serverFile) {
				return json(
					{ error: 'Version conflict', code: 'CONFLICT', serverFile: result.serverFile },
					{ status: 409 },
				);
			}
			throw error(404, 'File not found');
		}
		return json({ success: true, version: result.version });
	}

	try {
		if (!existingRow) {
			// Create new file
			if (body.baseVersion !== 0) {
				throw error(400, 'New file creation requires baseVersion 0');
			}
			const file = await createFile(DB, CONTENT, id, locals.account.id, body.name, body.content);
			return json(file, { status: 201 });
		} else {
			// Update existing file
			const file = await updateFile(DB, CONTENT, id, locals.account.id, body.name, body.content, body.baseVersion);
			return json(file);
		}
	} catch (err) {
		if (err instanceof ConflictError) {
			return json(
				{ error: err.message, code: 'CONFLICT', serverFile: err.serverFile },
				{ status: 409 },
			);
		}
		throw err;
	}
};

export const DELETE: RequestHandler = async ({ params, request, url, platform, locals }) => {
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

	if (!isValidUUID(id)) {
		throw error(400, 'Invalid file ID');
	}

	if (!request.headers.get('content-type')?.includes('application/json')) {
		throw error(400, 'Content-Type must be application/json');
	}

	let body: Record<string, unknown>;
	try {
		body = await request.json() as Record<string, unknown>;
	} catch {
		throw error(400, 'Invalid JSON body');
	}
	if (!isValidBaseVersion(body.baseVersion)) {
		throw error(400, 'baseVersion must be a non-negative integer');
	}

	const result = await deleteFile(DB, CONTENT, id, locals.account.id, body.baseVersion);
	if (!result.success) {
		if (result.serverFile) {
			return json(
				{ error: 'Version conflict', code: 'CONFLICT', serverFile: result.serverFile },
				{ status: 409 },
			);
		}
		throw error(404, 'File not found or already deleted');
	}

	return json({ success: true, version: result.version });
};
