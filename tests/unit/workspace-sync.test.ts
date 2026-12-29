import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';

import {
	isValidFileName,
	isValidUUID,
	isValidBaseVersion,
	buildR2Key,
	sha256Hex,
	MAX_CONTENT_SIZE,
} from '$lib/server/workspace/files';
import { SyncEngine, createConflictCopy } from '$lib/workspace/sync';
import type { LocalFile, WorkspaceServerFile } from '$lib/workspace/types';

// ─── Validation tests ─────────────────────────────────────────────────────────

describe('workspace validation', () => {
	describe('isValidFileName', () => {
		it('accepts normal markdown filenames', () => {
			expect(isValidFileName('notes.md')).toBe(true);
			expect(isValidFileName('my-document.md')).toBe(true);
			expect(isValidFileName('README.md')).toBe(true);
			expect(isValidFileName('a.md')).toBe(true);
		});

		it('rejects empty or too-long names', () => {
			expect(isValidFileName('')).toBe(false);
			expect(isValidFileName('a'.repeat(121))).toBe(false);
		});

		it('rejects names with path separators', () => {
			expect(isValidFileName('../foo.md')).toBe(false);
			expect(isValidFileName('dir/file.md')).toBe(false);
			expect(isValidFileName('\\windows\\path.md')).toBe(false);
		});

		it('rejects names with control characters', () => {
			expect(isValidFileName('file\x00.md')).toBe(false);
			expect(isValidFileName('file\n.md')).toBe(false);
		});

		it('rejects names with special chars', () => {
			expect(isValidFileName('file?.md')).toBe(false);
			expect(isValidFileName('file*.md')).toBe(false);
			expect(isValidFileName('file<.md')).toBe(false);
			expect(isValidFileName('file>.md')).toBe(false);
			expect(isValidFileName('file|.md')).toBe(false);
			expect(isValidFileName('file".md')).toBe(false);
		});
	});

	describe('isValidUUID', () => {
		it('accepts standard UUIDs', () => {
			expect(isValidUUID('00000000-0000-0000-0000-000000000000')).toBe(true);
			expect(isValidUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
		});

		it('accepts uppercase UUIDs', () => {
			expect(isValidUUID('550E8400-E29B-41D4-A716-446655440000')).toBe(true);
		});

		it('rejects non-UUID strings', () => {
			expect(isValidUUID('not-a-uuid')).toBe(false);
			expect(isValidUUID('')).toBe(false);
			expect(isValidUUID('123')).toBe(false);
		});
	});

	describe('isValidBaseVersion', () => {
		it('accepts zero and positive integers', () => {
			expect(isValidBaseVersion(0)).toBe(true);
			expect(isValidBaseVersion(1)).toBe(true);
			expect(isValidBaseVersion(42)).toBe(true);
		});

		it('rejects negative numbers', () => {
			expect(isValidBaseVersion(-1)).toBe(false);
		});

		it('rejects non-integers', () => {
			expect(isValidBaseVersion(1.5)).toBe(false);
			expect(isValidBaseVersion(NaN)).toBe(false);
		});
	});

	describe('MAX_CONTENT_SIZE', () => {
		it('is 2 MiB', () => {
			expect(MAX_CONTENT_SIZE).toBe(2 * 1024 * 1024);
		});
	});
});

// ─── R2 key construction tests ────────────────────────────────────────────────

describe('buildR2Key', () => {
	it('constructs the correct key format', () => {
		const key = buildR2Key('acct-1', 'file-1', 1, 'abc123');
		expect(key).toBe('workspace/acct-1/file-1/1-abc123.md');
	});

	it('handles version increments', () => {
		const key = buildR2Key('a', 'b', 5, 'def456');
		expect(key).toBe('workspace/a/b/5-def456.md');
	});

	it('includes content hash for immutability', () => {
		const key1 = buildR2Key('a', 'b', 1, 'hash1');
		const key2 = buildR2Key('a', 'b', 1, 'hash2');
		expect(key1).not.toBe(key2);
	});
});

// ─── SHA256 hex tests ─────────────────────────────────────────────────────────

describe('sha256Hex', () => {
	it('produces a 64-char hex string', async () => {
		const hash = await sha256Hex('hello');
		expect(hash).toHaveLength(64);
		expect(/^[0-9a-f]{64}$/.test(hash)).toBe(true);
	});

	it('is deterministic', async () => {
		const hash1 = await sha256Hex('hello');
		const hash2 = await sha256Hex('hello');
		expect(hash1).toBe(hash2);
	});

	it('differs for different inputs', async () => {
		const hash1 = await sha256Hex('hello');
		const hash2 = await sha256Hex('world');
		expect(hash1).not.toBe(hash2);
	});

	it('handles empty string', async () => {
		const hash = await sha256Hex('');
		expect(hash).toHaveLength(64);
	});
});

// ─── SyncEngine tests ─────────────────────────────────────────────────────────

describe('SyncEngine', () => {
	let engine: SyncEngine;
	const serverUrl = 'http://test.local';

	beforeEach(() => {
		engine = new SyncEngine(serverUrl);
	});

	describe('pushFile - success', () => {
		it('returns success with serverVersion on 200/201 response', async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				json: () => Promise.resolve({ id: 'file-1', version: 3 }),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const file: LocalFile = {
				id: 'file-1',
				name: 'test.md',
				content: '# Hello',
				baseVersion: 0,
				dirty: true,
				createdAt: 100,
				updatedAt: 100,
				deletedAt: null,
			};

			const result = await engine.pushFile(file);
			expect(result.success).toBe(true);
			expect(result.fileId).toBe('file-1');
			expect(result.serverVersion).toBe(3);

			// Verify the PUT body
			const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
			expect(callBody.name).toBe('test.md');
			expect(callBody.content).toBe('# Hello');
			expect(callBody.baseVersion).toBe(0);
		});

		it('returns success without serverVersion on delete (no version in response)', async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				json: () => Promise.resolve({ success: true }),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const file: LocalFile = {
				id: 'file-1',
				name: 'test.md',
				content: '# Hello',
				baseVersion: 1,
				dirty: true,
				createdAt: 100,
				updatedAt: 100,
				deletedAt: 200,
			};

			const result = await engine.pushFile(file);
			expect(result.success).toBe(true);
			expect(result.serverVersion).toBeUndefined();

			// Verify deleted flag in body
			const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
			expect(callBody.deleted).toBe(true);
		});
	});

	describe('pushFile - conflict', () => {
		it('returns conflict info on 409', async () => {
			const serverContent = '# Server version';
			const mockFetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 409,
				json: () => Promise.resolve({
					error: 'Version mismatch',
					code: 'CONFLICT',
					serverFile: {
						id: 'file-1',
						version: 2,
						content: serverContent,
						name: 'server.md',
					},
				}),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const file: LocalFile = {
				id: 'file-1',
				name: 'local.md',
				content: '# Local changes',
				baseVersion: 1,
				dirty: true,
				createdAt: 100,
				updatedAt: 200,
				deletedAt: null,
			};

			const result = await engine.pushFile(file);
			expect(result.success).toBe(false);
			expect(result.conflict).toBeDefined();
			expect(result.conflict!.serverVersion).toBe(2);
			expect(result.conflict!.serverContent).toBe(serverContent);
		});
	});

	describe('pushFile - network error', () => {
		it('returns error result on fetch failure', async () => {
			const mockFetch = vi.fn().mockRejectedValue(new Error('Network failure'));
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const file: LocalFile = {
				id: 'file-1',
				name: 'test.md',
				content: 'x',
				baseVersion: 0,
				dirty: true,
				createdAt: 100,
				updatedAt: 100,
				deletedAt: null,
			};

			const result = await engine.pushFile(file);
			expect(result.success).toBe(false);
			expect(result.error).toContain('Network failure');
		});
	});

	describe('pushDirty', () => {
		it('pushes dirty files including soft-deleted ones', async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				json: () => Promise.resolve({ version: 1 }),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const files: LocalFile[] = [
				{ id: 'f1', name: 'a.md', content: 'a', baseVersion: 0, dirty: true, createdAt: 1, updatedAt: 1, deletedAt: null },
				{ id: 'f2', name: 'b.md', content: 'b', baseVersion: 1, dirty: false, createdAt: 2, updatedAt: 2, deletedAt: null },
				{ id: 'f3', name: 'c.md', content: 'c', baseVersion: 0, dirty: true, createdAt: 3, updatedAt: 3, deletedAt: 99 },
			];

			const results = await engine.pushDirty(files);
			expect(results).toHaveLength(2);
			expect(results[0].fileId).toBe('f1');
			expect(results[1].fileId).toBe('f3');
		});

		it('sends deleted:true for soft-deleted files', async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				json: () => Promise.resolve({ success: true }),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const files: LocalFile[] = [
				{ id: 'f1', name: 'a.md', content: 'a', baseVersion: 1, dirty: true, createdAt: 1, updatedAt: 1, deletedAt: 99 },
			];

			await engine.pushDirty(files);
			const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
			expect(callBody.deleted).toBe(true);
		});
	});

	describe('fetchServerList', () => {
		it('returns parsed server files', async () => {
			const serverFiles: WorkspaceServerFile[] = [
				{ id: 'sf1', accountId: 'a1', name: 's.md', sizeBytes: 10, version: 1, contentHash: 'abc', r2Key: 'k', createdAt: 100, updatedAt: 200, deletedAt: null },
			];
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				json: () => Promise.resolve(serverFiles),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const result = await engine.fetchServerList();
			expect(result).toEqual(serverFiles);
		});

		it('throws on non-ok response', async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 500,
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			await expect(engine.fetchServerList()).rejects.toThrow('500');
		});
	});

	describe('pullFiles', () => {
		it('fetches files missing locally', async () => {
			const serverFiles: WorkspaceServerFile[] = [
				{ id: 'sf1', accountId: 'a1', name: 's.md', sizeBytes: 10, version: 1, contentHash: 'abc', r2Key: 'k', createdAt: 100, updatedAt: 200, deletedAt: null },
			];
			const mockFetch = vi.fn()
				.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(serverFiles) })
				.mockResolvedValueOnce({
					ok: true,
					json: () => Promise.resolve({ ...serverFiles[0], content: '# server content' }),
				});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const result = await engine.pullFiles(new Map());
			expect(result.fetched).toBe(1);
			expect(result.files[0].id).toBe('sf1');
			expect(result.files[0].content).toBe('# server content');
		});

		it('skips files that exist locally and are dirty', async () => {
			const serverFiles: WorkspaceServerFile[] = [
				{ id: 'sf1', accountId: 'a1', name: 's.md', sizeBytes: 10, version: 1, contentHash: 'abc', r2Key: 'k', createdAt: 100, updatedAt: 200, deletedAt: null },
			];
			const mockFetch = vi.fn().mockResolvedValueOnce({
				ok: true,
				json: () => Promise.resolve(serverFiles),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const localMap = new Map<string, LocalFile>();
			localMap.set('sf1', {
				id: 'sf1', name: 's.md', content: 'local dirty', baseVersion: 1, dirty: true,
				createdAt: 50, updatedAt: 300, deletedAt: null,
			});

			const result = await engine.pullFiles(localMap);
			expect(result.fetched).toBe(0);
			expect(mockFetch).toHaveBeenCalledTimes(1);
		});

		it('fetches files where server version > local baseVersion and local is not dirty', async () => {
			const serverFiles: WorkspaceServerFile[] = [
				{ id: 'sf1', accountId: 'a1', name: 's.md', sizeBytes: 10, version: 2, contentHash: 'def', r2Key: 'k2', createdAt: 100, updatedAt: 500, deletedAt: null },
			];
			const mockFetch = vi.fn()
				.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(serverFiles) })
				.mockResolvedValueOnce({
					ok: true,
					json: () => Promise.resolve({ ...serverFiles[0], content: '# newer' }),
				});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const localMap = new Map<string, LocalFile>();
			localMap.set('sf1', {
				id: 'sf1', name: 's.md', content: 'older', baseVersion: 1, dirty: false,
				createdAt: 50, updatedAt: 300, deletedAt: null,
			});

			const result = await engine.pullFiles(localMap);
			expect(result.fetched).toBe(1);
			expect(result.files[0].content).toBe('# newer');
		});

		it('skips file when server version <= local baseVersion (local not dirty)', async () => {
			const serverFiles: WorkspaceServerFile[] = [
				{ id: 'sf1', accountId: 'a1', name: 's.md', sizeBytes: 10, version: 1, contentHash: 'abc', r2Key: 'k', createdAt: 100, updatedAt: 200, deletedAt: null },
			];
			const mockFetch = vi.fn().mockResolvedValueOnce({
				ok: true,
				json: () => Promise.resolve(serverFiles),
			});
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const localMap = new Map<string, LocalFile>();
			localMap.set('sf1', {
				id: 'sf1', name: 's.md', content: 'same', baseVersion: 1, dirty: false,
				createdAt: 50, updatedAt: 100, deletedAt: null,
			});

			const result = await engine.pullFiles(localMap);
			expect(result.fetched).toBe(0);
			expect(mockFetch).toHaveBeenCalledTimes(1);
		});
	});

	describe('sync', () => {
		it('performs push-then-pull', async () => {
			const mockFetch = vi.fn()
				// push: dirty file
				.mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ version: 1 }) })
				// pull list
				.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve([]) });
			engine = new SyncEngine(serverUrl, mockFetch as unknown as typeof fetch);

			const localMap = new Map<string, LocalFile>();
			localMap.set('f1', {
				id: 'f1', name: 'a.md', content: 'x', baseVersion: 0, dirty: true,
				createdAt: 1, updatedAt: 1, deletedAt: null,
			});

			const result = await engine.sync(localMap);
			expect(result.pushed).toHaveLength(1);
			expect(result.pushed[0].fileId).toBe('f1');
			expect(result.pushed[0].success).toBe(true);
			expect(result.pushed[0].serverVersion).toBe(1);
			expect(result.pulled.fetched).toBe(0);
		});
	});
});

// ─── Conflict copy tests ──────────────────────────────────────────────────────

describe('createConflictCopy', () => {
	it('creates a new LocalFile with server content and (server conflict) naming', () => {
		const copy = createConflictCopy('# server version', 'doc.md', ['doc.md']);
		expect(copy.content).toBe('# server version');
		expect(copy.baseVersion).toBe(0);
		expect(copy.dirty).toBe(true);
		expect(copy.deletedAt).toBeNull();
		expect(copy.name).toBe('doc (server conflict).md');
	});

	it('does not conflict if base name is free', () => {
		const copy = createConflictCopy('content', 'new-doc.md', ['doc.md']);
		expect(copy.name).toBe('new-doc.md');
	});

	it('increments conflict counter for already-conflicted names', () => {
		const copy = createConflictCopy('c', 'doc (server conflict).md', ['doc.md', 'doc (server conflict).md']);
		expect(copy.name).toBe('doc (server conflict) (server conflict).md');
	});

	it('uses (server conflict) suffix for files that exist but have no conflict copy yet', () => {
		const copy = createConflictCopy('content', 'notes.md', ['notes.md', 'other.md']);
		expect(copy.name).toBe('notes (server conflict).md');
	});
});
