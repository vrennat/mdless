import type { Account } from '$lib/server/auth/types';
import { sha256Hex } from '$lib/server/auth/tokens';

export { sha256Hex } from '$lib/server/auth/tokens';

export interface WorkspaceFile {
	id: string;
	accountId: string;
	name: string;
	sizeBytes: number;
	version: number;
	contentHash: string;
	r2Key: string;
	createdAt: number;
	updatedAt: number;
	deletedAt: number | null;
}

export interface WorkspaceFileRow {
	id: string;
	account_id: string;
	name: string;
	size_bytes: number;
	version: number;
	content_hash: string;
	r2_key: string;
	created_at: number;
	updated_at: number;
	deleted_at: number | null;
}

export interface WorkspaceFileWithContent extends WorkspaceFile {
	content: string;
}

const FILE_NAME_REGEX = /^[^\\/:*?"<>|\x00-\x1f]{1,120}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MAX_CONTENT_SIZE = 2 * 1024 * 1024; // 2 MiB

export function isValidFileName(name: string): boolean {
	return FILE_NAME_REGEX.test(name);
}

export function isValidUUID(id: string): boolean {
	return UUID_REGEX.test(id);
}

export function isValidBaseVersion(v: unknown): v is number {
	return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

export function buildR2Key(accountId: string, fileId: string, version: number, contentHash: string): string {
	return `workspace/${accountId}/${fileId}/${version}-${contentHash}.md`;
}

function rowToFile(row: WorkspaceFileRow): WorkspaceFile {
	return {
		id: row.id,
		accountId: row.account_id,
		name: row.name,
		sizeBytes: row.size_bytes,
		version: row.version,
		contentHash: row.content_hash,
		r2Key: row.r2_key,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
		deletedAt: row.deleted_at,
	};
}

/** Fetch a workspace file row by id and account_id. Returns null if not found or owned by another account. */
export async function getFileRow(db: D1Database, id: string, accountId: string): Promise<WorkspaceFileRow | null> {
	return db
		.prepare('SELECT id, account_id, name, size_bytes, version, content_hash, r2_key, created_at, updated_at, deleted_at FROM workspace_files WHERE id = ? AND account_id = ?')
		.bind(id, accountId)
		.first<WorkspaceFileRow>();
}

/** List workspace metadata, including tombstones needed for cross-device deletion sync. */
export async function listFiles(db: D1Database, accountId: string): Promise<WorkspaceFile[]> {
	const result = await db
		.prepare('SELECT id, account_id, name, size_bytes, version, content_hash, r2_key, created_at, updated_at, deleted_at FROM workspace_files WHERE account_id = ? ORDER BY updated_at DESC')
		.bind(accountId)
		.all<WorkspaceFileRow>();

	return (result.results ?? []).map(rowToFile);
}

/** Get file metadata + R2 content. Returns null if not found or owned by another account. */
export async function getFileWithContent(db: D1Database, r2: R2Bucket, id: string, accountId: string): Promise<WorkspaceFileWithContent | null> {
	const row = await getFileRow(db, id, accountId);
	if (!row) return null;

	const object = await r2.get(row.r2_key);
	if (!object) return null;

	const content = await object.text();

	return { ...rowToFile(row), content };
}

/** Create a new workspace file. Returns the new file metadata. Throws ConflictError if id already exists. */
export async function createFile(
	db: D1Database,
	r2: R2Bucket,
	id: string,
	accountId: string,
	name: string,
	content: string
): Promise<WorkspaceFile> {
	const now = Math.floor(Date.now() / 1000);
	const contentHash = await sha256Hex(content);
	const sizeBytes = new TextEncoder().encode(content).length;
	const version = 1;
	const r2Key = buildR2Key(accountId, id, version, contentHash);

	// Write R2 candidate first
	await r2.put(r2Key, content, {
		httpMetadata: { contentType: 'text/markdown; charset=utf-8' },
		customMetadata: {
			accountId,
			fileId: id,
			version: String(version),
			contentHash,
		},
	});

	// Conditional D1 insert (expects id to be unique)
	try {
		const insertResult = await db
			.prepare('INSERT INTO workspace_files (id, account_id, name, size_bytes, version, content_hash, r2_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
			.bind(id, accountId, name, sizeBytes, version, contentHash, r2Key, now, now)
			.run();

		if (!insertResult.success) {
			await r2.delete(r2Key);
			throw new ConflictError('File creation failed', emptyConflictBody(id, accountId));
		}
	} catch (cause) {
		if (cause instanceof ConflictError) throw cause;
		const existing = await getFileRow(db, id, accountId);
		// Never delete an object that a concurrent winner now references.
		if (!existing || existing.r2_key !== r2Key) await r2.delete(r2Key);
		if (existing) {
			const object = await r2.get(existing.r2_key);
			throw new ConflictError('File already exists', {
				...rowToFile(existing),
				content: object ? await object.text() : '',
			});
		}
		throw cause;
	}

	return {
		id,
		accountId,
		name,
		sizeBytes,
		version,
		contentHash,
		r2Key,
		createdAt: now,
		updatedAt: now,
		deletedAt: null,
	};
}

function emptyConflictBody(id: string, accountId: string): WorkspaceFileWithContent {
	return {
		id,
		accountId,
		name: '',
		version: 0,
		content: '',
		contentHash: '',
		r2Key: '',
		sizeBytes: 0,
		createdAt: 0,
		updatedAt: 0,
		deletedAt: null,
	};
}

/** Update an existing workspace file with optimistic concurrency. Returns updated metadata. Throws ConflictError on version mismatch. */
export async function updateFile(
	db: D1Database,
	r2: R2Bucket,
	id: string,
	accountId: string,
	name: string,
	content: string,
	expectedVersion: number,
): Promise<WorkspaceFile> {
	const now = Math.floor(Date.now() / 1000);
	const contentHash = await sha256Hex(content);
	const sizeBytes = new TextEncoder().encode(content).length;
	const newVersion = expectedVersion + 1;
	const r2Key = buildR2Key(accountId, id, newVersion, contentHash);

	// Read current row for conflict check
	const currentRow = await getFileRow(db, id, accountId);
	if (!currentRow) {
		throw new ConflictError('File not found on server', emptyConflictBody(id, accountId));
	}

	if (currentRow.version !== expectedVersion) {
		// Conflict: read current content from R2 for conflict response
		const currentObj = await r2.get(currentRow.r2_key);
		const currentContent = currentObj ? await currentObj.text() : '';
		throw new ConflictError('Version mismatch', { ...rowToFile(currentRow), content: currentContent });
	}

	// Write R2 candidate
	await r2.put(r2Key, content, {
		httpMetadata: { contentType: 'text/markdown; charset=utf-8' },
		customMetadata: {
			accountId,
			fileId: id,
			version: String(newVersion),
			contentHash,
		},
	});

	// Conditional D1 update (version must still match)
	const updateResult = await db
		.prepare('UPDATE workspace_files SET name = ?, size_bytes = ?, version = ?, content_hash = ?, r2_key = ?, updated_at = ? WHERE id = ? AND account_id = ? AND version = ?')
		.bind(name, sizeBytes, newVersion, contentHash, r2Key, now, id, accountId, expectedVersion)
		.run();

	if (updateResult.meta.changes === 0) {
		// Re-read before cleanup so we never delete a concurrent winner's object.
		const refreshedRow = await getFileRow(db, id, accountId);
		if (!refreshedRow || refreshedRow.r2_key !== r2Key) await r2.delete(r2Key);
		if (refreshedRow) {
			const refreshedObj = await r2.get(refreshedRow.r2_key);
			const refreshedContent = refreshedObj ? await refreshedObj.text() : '';
			throw new ConflictError('Concurrent modification', { ...rowToFile(refreshedRow), content: refreshedContent });
		}
		throw new ConflictError('File not found', emptyConflictBody(id, accountId));
	}

	return {
		id,
		accountId,
		name,
		sizeBytes,
		version: newVersion,
		contentHash,
		r2Key,
		createdAt: currentRow.created_at,
		updatedAt: now,
		deletedAt: null,
	};
}

/** Soft-delete a workspace file with optional version check. Returns success and optional conflict info. */
export async function deleteFile(
	db: D1Database,
	r2: R2Bucket,
	id: string,
	accountId: string,
	expectedVersion?: number,
): Promise<{ success: boolean; version?: number; serverFile?: WorkspaceFileWithContent }> {
	const now = Math.floor(Date.now() / 1000);

	let query: D1PreparedStatement;
	if (expectedVersion !== undefined) {
		query = db.prepare('UPDATE workspace_files SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND account_id = ? AND version = ? AND deleted_at IS NULL')
			.bind(now, now, id, accountId, expectedVersion);
	} else {
		query = db.prepare('UPDATE workspace_files SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND account_id = ? AND deleted_at IS NULL')
			.bind(now, now, id, accountId);
	}

	const result = await query.run();
	if (result.meta.changes === 0) {
		// Version mismatch, already deleted, or not found
		const currentRow = await getFileRow(db, id, accountId);
		if (!currentRow) return { success: false };
		// Read current R2 content for conflict response
		const currentObj = await r2.get(currentRow.r2_key);
		const currentContent = currentObj ? await currentObj.text() : '';
		return {
			success: false,
			serverFile: { ...rowToFile(currentRow), content: currentContent },
		};
	}

	const deleted = await getFileRow(db, id, accountId);
	return { success: true, version: deleted?.version };
}

export class ConflictError extends Error {
	public readonly serverFile: WorkspaceFileWithContent;

	constructor(message: string, serverFile: WorkspaceFileWithContent) {
		super(message);
		this.name = 'ConflictError';
		this.serverFile = serverFile;
	}
}
