import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';

import {
	canUseIndexedDB, listFiles, getFile, putFile, softDeleteFile,
	queueSyncOperation, getPendingSyncOperations, removeSyncOperation, clearSyncQueue
} from '$lib/workspace/db';
import { loadPreferences, savePreferences, updatePreferences } from '$lib/workspace/preferences';
import {
	createNewFile, renameFile, openTab, closeTab, reorderTab,
	moveTabLeft, moveTabRight, conflictCopyName
} from '$lib/workspace/state';
import { AutosaveScheduler } from '$lib/workspace/autosave';
import * as db from '$lib/workspace/db';
import type { LocalFile } from '$lib/workspace/types';

function clearAllDatabases(): Promise<void> {
	return new Promise((resolve) => {
		const req = indexedDB.deleteDatabase('mdless-workspace');
		req.onsuccess = () => resolve();
		req.onerror = () => resolve();
		req.onblocked = () => resolve();
	});
}

// ─── db tests ─────────────────────────────────────────────────────────────────

describe('IndexedDB wrapper', () => {
	beforeEach(async () => {
		await clearAllDatabases();
	});

	it('canUseIndexedDB returns true in test env', async () => {
		await expect(canUseIndexedDB()).resolves.toBe(true);
	});

	it('putFile and getFile round-trip', async () => {
		const file = {
			id: 'f1',
			name: 'test.md',
			content: '# Hello',
			baseVersion: 0,
			dirty: true,
			createdAt: 100,
			updatedAt: 100,
			deletedAt: null,
		};
		await putFile(file);
		const result = await getFile('f1');
		expect(result).toEqual(file);
	});

	it('putFile strips reactive proxies before IndexedDB cloning', async () => {
		const file = new Proxy<LocalFile>({
			id: 'proxied',
			name: 'proxied.md',
			content: '# Safe to clone',
			baseVersion: 1,
			dirty: false,
			createdAt: 100,
			updatedAt: 200,
			deletedAt: null,
		}, {});

		await expect(putFile(file)).resolves.toBeUndefined();
		await expect(getFile('proxied')).resolves.toEqual({ ...file });
	});

	it('listFiles returns all files', async () => {
		await putFile({ id: 'f1', name: 'a.md', content: '', baseVersion: 0, dirty: true, createdAt: 1, updatedAt: 1, deletedAt: null });
		await putFile({ id: 'f2', name: 'b.md', content: '', baseVersion: 0, dirty: true, createdAt: 2, updatedAt: 2, deletedAt: null });
		const files = await listFiles();
		expect(files).toHaveLength(2);
	});

	it('softDeleteFile sets deletedAt and keeps dirty=true', async () => {
		const file: LocalFile = { id: 'f1', name: 'test.md', content: 'hi', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null };
		await putFile(file);
		await softDeleteFile('f1');
		const result = await getFile('f1');
		expect(result!.deletedAt).toBeGreaterThan(100);
		expect(result!.dirty).toBe(true);
		expect(result!.content).toBe('hi');
	});

	it('softDeleteFile uses immutable object (original unchanged)', async () => {
		const file: LocalFile = { id: 'f1', name: 'test.md', content: 'hi', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null };
		await putFile(file);
		const originalDeletedAt = file.deletedAt;
		await softDeleteFile('f1');
		expect(file.deletedAt).toBe(originalDeletedAt);
		expect(file.dirty).toBe(true);
	});

	it('getFile returns undefined for missing id', async () => {
		const result = await getFile('nonexistent');
		expect(result).toBeUndefined();
	});

	it('syncQueue round-trip', async () => {
		const op = { id: 'op1', fileId: 'f1', type: 'update' as const, payload: 'content', createdAt: 100, retries: 0 };
		await queueSyncOperation(op);
		const ops = await getPendingSyncOperations();
		expect(ops).toHaveLength(1);
		expect(ops[0]).toEqual(op);
	});

	it('removeSyncOperation removes from queue', async () => {
		await queueSyncOperation({ id: 'op1', fileId: 'f1', type: 'create', payload: '', createdAt: 100, retries: 0 });
		await queueSyncOperation({ id: 'op2', fileId: 'f2', type: 'update', payload: '', createdAt: 101, retries: 0 });
		await removeSyncOperation('op1');
		const ops = await getPendingSyncOperations();
		expect(ops).toHaveLength(1);
		expect(ops[0].id).toBe('op2');
	});

	it('clearSyncQueue empties queue', async () => {
		await queueSyncOperation({ id: 'op1', fileId: 'f1', type: 'create', payload: '', createdAt: 100, retries: 0 });
		await clearSyncQueue();
		const ops = await getPendingSyncOperations();
		expect(ops).toHaveLength(0);
	});
});

// ─── preferences tests ────────────────────────────────────────────────────────

describe('Preferences', () => {
	let store: Record<string, string>;

	beforeEach(() => {
		store = {};
		vi.mocked(localStorage.getItem).mockImplementation((key: string) => store[key] ?? null);
		vi.mocked(localStorage.setItem).mockImplementation((key: string, value: string) => { store[key] = value; });
		vi.mocked(localStorage.removeItem).mockImplementation((key: string) => { delete store[key]; });
		vi.mocked(localStorage.clear).mockImplementation(() => { store = {}; });
	});

	it('returns defaults when nothing stored', () => {
		const prefs = loadPreferences();
		expect(prefs).toEqual({ activeTabIds: [], activeFileId: null, showPreview: true });
	});

	it('save and load round-trip', () => {
		savePreferences({ activeTabIds: ['t1', 't2'], activeFileId: 'f1', showPreview: false });
		const loaded = loadPreferences();
		expect(loaded).toEqual({ activeTabIds: ['t1', 't2'], activeFileId: 'f1', showPreview: false });
	});

	it('updatePreferences merges partial', () => {
		const updated = updatePreferences({ showPreview: false });
		expect(updated.showPreview).toBe(false);
		expect(updated.activeTabIds).toEqual([]);
	});

	it('handles corrupted JSON gracefully', () => {
		store['mdless-workspace-prefs'] = 'not json';
		const prefs = loadPreferences();
		expect(prefs).toEqual({ activeTabIds: [], activeFileId: null, showPreview: true });
	});

	it('rejects non-string tabIds and non-boolean showPreview', () => {
		store['mdless-workspace-prefs'] = JSON.stringify({ activeTabIds: [1, 'valid'], showPreview: 'no' });
		const prefs = loadPreferences();
		expect(prefs.activeTabIds).toEqual([]);
		expect(prefs.showPreview).toBe(true);
	});

	it('accepts string tabIds and boolean showPreview', () => {
		store['mdless-workspace-prefs'] = JSON.stringify({ activeTabIds: ['tab1', 'tab2'], showPreview: false });
		const prefs = loadPreferences();
		expect(prefs.activeTabIds).toEqual(['tab1', 'tab2']);
		expect(prefs.showPreview).toBe(false);
	});
});

// ─── state tests ──────────────────────────────────────────────────────────────

describe('Workspace state helpers', () => {
	it('createNewFile with default name has baseVersion=0 and dirty=true', () => {
		const file = createNewFile();
		expect(file.id).toBeTruthy();
		expect(file.name).toBe('untitled.md');
		expect(file.content).toBe('');
		expect(file.baseVersion).toBe(0);
		expect(file.dirty).toBe(true);
		expect(file.deletedAt).toBeNull();
	});

	it('createNewFile with custom name', () => {
		const file = createNewFile('my-doc.md');
		expect(file.name).toBe('my-doc.md');
		expect(file.baseVersion).toBe(0);
		expect(file.dirty).toBe(true);
	});

	it('renameFile updates name and updatedAt', () => {
		const file = createNewFile('old.md');
		const oldFile: LocalFile = { ...file, updatedAt: file.updatedAt - 1 };
		const renamed = renameFile(oldFile, 'new.md');
		expect(renamed.name).toBe('new.md');
		expect(renamed.id).toBe(file.id);
		expect(renamed.updatedAt).toBeGreaterThan(oldFile.updatedAt);
	});

	it('openTab adds new tab', () => {
		const file = createNewFile();
		const tabs = openTab([], file);
		expect(tabs).toHaveLength(1);
		expect(tabs[0].fileId).toBe(file.id);
	});

	it('openTab does not duplicate', () => {
		const file = createNewFile();
		const tabs = openTab(openTab([], file), file);
		expect(tabs).toHaveLength(1);
	});

	it('closeTab removes tab', () => {
		const file = createNewFile();
		const tabs = openTab([], file);
		const result = closeTab(tabs, tabs[0].id);
		expect(result).toHaveLength(0);
	});

	it('reorderTab reorders correctly', () => {
		const f1 = createNewFile();
		const f2 = createNewFile();
		const f3 = createNewFile();
		let tabs = openTab(openTab(openTab([], f1), f2), f3);
		tabs = reorderTab(tabs, 0, 2);
		expect(tabs[2].fileId).toBe(f1.id);
	});

	it('reorderTab out of bounds returns original', () => {
		const f1 = createNewFile();
		const tabs = openTab([], f1);
		expect(reorderTab(tabs, 0, 5)).toBe(tabs);
	});

	it('moveTabLeft moves tab left', () => {
		const f1 = createNewFile('a.md');
		const f2 = createNewFile('b.md');
		let tabs = openTab(openTab([], f1), f2);
		tabs = moveTabLeft(tabs, tabs[1].id);
		expect(tabs[0].fileId).toBe(f2.id);
	});

	it('moveTabRight moves tab right', () => {
		const f1 = createNewFile('a.md');
		const f2 = createNewFile('b.md');
		let tabs = openTab(openTab([], f1), f2);
		tabs = moveTabRight(tabs, tabs[0].id);
		expect(tabs[1].fileId).toBe(f1.id);
	});

	it('conflictCopyName appends (1), (2) ...', () => {
		const names = ['doc.md', 'doc (1).md', 'doc (2).md'];
		expect(conflictCopyName(names, 'doc.md')).toBe('doc (3).md');
	});

	it('conflictCopyName returns base if no conflict', () => {
		expect(conflictCopyName(['a.md'], 'b.md')).toBe('b.md');
	});
});

// ─── autosave tests ───────────────────────────────────────────────────────────

describe('AutosaveScheduler', () => {
	beforeEach(async () => {
		await clearAllDatabases();
	});

	it('writes after debounce delay', async () => {
		const scheduler = new AutosaveScheduler(10);
		const file: LocalFile = { id: 'f1', name: 't.md', content: 'hi', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null };
		scheduler.schedule(file);
		expect(scheduler.pendingCount).toBe(1);
		await new Promise((r) => setTimeout(r, 50));
		expect(scheduler.pendingCount).toBe(0);
		const saved = await getFile('f1');
		expect(saved?.content).toBe('hi');
		scheduler.destroy();
	});

	it('debounces: only last write persists', async () => {
		const scheduler = new AutosaveScheduler(30);
		scheduler.schedule({ id: 'f1', name: 't.md', content: 'v1', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null });
		await new Promise((r) => setTimeout(r, 10));
		scheduler.schedule({ id: 'f1', name: 't.md', content: 'v2', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 200, deletedAt: null });
		await new Promise((r) => setTimeout(r, 50));
		const saved = await getFile('f1');
		expect(saved?.content).toBe('v2');
		scheduler.destroy();
	});

	it('uses immutable snapshots (original unchanged after schedule)', async () => {
		const scheduler = new AutosaveScheduler(10);
		const file: LocalFile = { id: 'f1', name: 't.md', content: 'original', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null };
		scheduler.schedule(file);
		file.content = 'mutated after schedule';
		await new Promise((r) => setTimeout(r, 50));
		const saved = await getFile('f1');
		expect(saved?.content).toBe('original');
		scheduler.destroy();
	});

	it('flushAll writes all pending', async () => {
		const scheduler = new AutosaveScheduler(9999);
		scheduler.schedule({ id: 'f1', name: 'a.md', content: 'a', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null });
		scheduler.schedule({ id: 'f2', name: 'b.md', content: 'b', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null });
		await scheduler.flushAll();
		expect(scheduler.pendingCount).toBe(0);
		const f1 = await getFile('f1');
		const f2 = await getFile('f2');
		expect(f1?.content).toBe('a');
		expect(f2?.content).toBe('b');
		scheduler.destroy();
	});

	it('cancel prevents write', async () => {
		const scheduler = new AutosaveScheduler(10);
		scheduler.schedule({ id: 'f1', name: 't.md', content: 'will not save', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null });
		scheduler.cancel('f1');
		await new Promise((r) => setTimeout(r, 50));
		const saved = await getFile('f1');
		expect(saved).toBeUndefined();
		scheduler.destroy();
	});

	it('cancelAll clears all pending', () => {
		const scheduler = new AutosaveScheduler(10);
		scheduler.schedule({ id: 'f1', name: 'a.md', content: '', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null });
		scheduler.schedule({ id: 'f2', name: 'b.md', content: '', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null });
		scheduler.cancelAll();
		expect(scheduler.pendingCount).toBe(0);
		scheduler.destroy();
	});

	it('destroy cancels all', () => {
		const scheduler = new AutosaveScheduler(10);
		scheduler.schedule({ id: 'f1', name: 't.md', content: '', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null });
		scheduler.destroy();
		expect(scheduler.pendingCount).toBe(0);
	});

	it('retry exhaustion calls error callback', async () => {
		const scheduler = new AutosaveScheduler(10, 2);
		const onError = vi.fn();
		scheduler.onError = onError;

		// Spy on putFile to reject writes
		const putSpy = vi.spyOn(db, 'putFile').mockRejectedValue(new Error('write failed'));

		const file: LocalFile = { id: 'f1', name: 't.md', content: 'x', baseVersion: 0, dirty: true, createdAt: 100, updatedAt: 100, deletedAt: null };
		scheduler.schedule(file);

		// Wait for initial attempt + 2 retries with backoff (~10ms, ~20ms, ~40ms)
		await new Promise((r) => setTimeout(r, 300));

		expect(onError).toHaveBeenCalledTimes(1);
		expect(onError).toHaveBeenCalledWith('f1', expect.any(Error));

		putSpy.mockRestore();
		scheduler.destroy();
	});
});
