import type { LocalFile, SyncPushResult, SyncPullResult, Tab } from '$lib/workspace/types';
import { createConflictCopy } from '$lib/workspace/sync';
import { createNewFile, openTab } from '$lib/workspace/state';
import * as db from '$lib/workspace/db';
import { loadPreferences } from '$lib/workspace/preferences';
import type { WorkspacePreferences } from '$lib/workspace/types';

const PREVIEW_SIZE_LIMIT = 100 * 1024;

/** Welcome message content. */
export const WELCOME_CONTENT = [
	'# Welcome to mdless Workspace',
	'',
	'This is your personal markdown workspace. Files are saved locally in your browser.',
	'',
	'## Getting started',
	'- Use the sidebar to create, rename, and organize files',
	'- Press Cmd/Ctrl+N to create a new file',
	'- Press Cmd/Ctrl+S to save and sync',
	'- Press Cmd/Ctrl+W to close the current tab',
	'- Markdown formatting renders inline and reveals its source while you edit it',
	'',
	'## Features',
	'- Local-first: all edits are saved to IndexedDB',
	'- Cloud sync when signed in',
	'- Obsidian-style live preview editing',
	'- Tabs appear when multiple files are open',
	'- Conflict-safe cloud sync across devices',
	'',
	'Start writing by creating a new file or opening an existing one.',
].join('\n');

export function isContentLarge(content: string): boolean {
	return new TextEncoder().encode(content).length > PREVIEW_SIZE_LIMIT;
}

export function serverSecondsToMs(seconds: number): number {
	return seconds * 1000;
}

export function serverSecondsOrNull(seconds: number | null): number | null {
	return seconds !== null ? seconds * 1000 : null;
}

/**
 * Result of workspace initialization.
 */
export interface WorkspaceInitResult {
	files: LocalFile[];
	tabs: Tab[];
	activeFileId: string | null;
	previewOpen: boolean;
	showPreviewToggle: boolean;
}

/**
 * Load workspace from IDB: migrate legacy draft, create welcome file, restore prefs.
 */
export async function initWorkspace(idbAvailable: boolean): Promise<WorkspaceInitResult> {
	const storedFiles = await db.listFiles();
	let allFiles = [...storedFiles];
	let activeFiles = allFiles.filter((file) => file.deletedAt === null);

	// Migrate legacy mdless-draft
	const legacyDraft =
		typeof localStorage !== 'undefined' ? localStorage.getItem('mdless-draft') : null;
	if (legacyDraft && legacyDraft.trim()) {
		const alreadyMigrated = activeFiles.some(
			(f) => f.name === 'draft.md' && f.content === legacyDraft,
		);
		if (!alreadyMigrated) {
			const draftFile: LocalFile = {
				...createNewFile('draft.md'),
				content: legacyDraft,
				dirty: true,
			};
			await db.putFile(draftFile);
			allFiles = [...allFiles, draftFile];
			activeFiles = [...activeFiles, draftFile];
			localStorage.removeItem('mdless-draft');
		}
	}

	// Create welcome file if none exist
	if (activeFiles.length === 0) {
		const welcome: LocalFile = {
			...createNewFile('welcome.md'),
			content: WELCOME_CONTENT,
			dirty: true,
		};
		await db.putFile(welcome);
		allFiles = [...allFiles, welcome];
		activeFiles = [...activeFiles, welcome];
	}

	// Restore preferences
	const prefs = loadPreferences();
	const restoredTabs: Tab[] = [];
	for (const fileId of prefs.activeTabIds) {
		const f = activeFiles.find((x) => x.id === fileId);
		if (f) restoredTabs.push({ id: crypto.randomUUID(), fileId: f.id, name: f.name });
	}

	let activeFileId = prefs.activeFileId ?? null;
	if (activeFileId && !activeFiles.some((f) => f.id === activeFileId)) {
		activeFileId = null;
	}
	if (!activeFileId && restoredTabs.length > 0) {
		activeFileId = restoredTabs[0].fileId;
	} else if (!activeFileId && activeFiles.length > 0) {
		activeFileId = activeFiles[0].id;
		const tab = { id: crypto.randomUUID(), fileId: activeFiles[0].id, name: activeFiles[0].name };
		if (!restoredTabs.some((t) => t.fileId === activeFiles[0].id)) {
			restoredTabs.push(tab);
		}
	}

	// Ensure active file has a tab
	if (activeFileId && !restoredTabs.some((t) => t.fileId === activeFileId)) {
		const f = activeFiles.find((x) => x.id === activeFileId);
		if (f) restoredTabs.push({ id: crypto.randomUUID(), fileId: f.id, name: f.name });
	}

	return {
		files: allFiles,
		tabs: restoredTabs,
		activeFileId,
		previewOpen: prefs.showPreview,
		showPreviewToggle: true,
	};
}

/**
 * Generate a unique name avoiding collisions with existing names.
 */
export function uniqueName(baseName: string, existingNames: string[]): string {
	let name = baseName;
	let counter = 1;
	while (existingNames.includes(name)) {
		const dotIdx = baseName.lastIndexOf('.');
		const base = dotIdx >= 0 ? baseName.slice(0, dotIdx) : baseName;
		const ext = dotIdx >= 0 ? baseName.slice(dotIdx) : '';
		name = `${base} (${counter})${ext}`;
		counter++;
	}
	return name;
}

/**
 * Reconcile push results against current files.
 */
export function reconcilePushResults(
	files: LocalFile[],
	results: SyncPushResult[],
): { updated: LocalFile[]; conflictFiles: LocalFile[]; newDirty: string[] } {
	const updated = [...files];
	const conflictFiles: LocalFile[] = [];
	const newDirty: string[] = [];

	for (const result of results) {
		if (result.success) {
			const idx = updated.findIndex((f) => f.id === result.fileId);
			if (idx >= 0) {
				const existing = updated[idx];
				updated[idx] = {
					...existing,
					dirty: false,
					baseVersion: result.serverVersion !== undefined
						? result.serverVersion
						: existing.baseVersion,
				};
			}
		} else if (result.conflict) {
			const localIndex = updated.findIndex((file) => file.id === result.fileId);
			if (localIndex >= 0) {
				updated[localIndex] = {
					...updated[localIndex],
					baseVersion: result.conflict.serverVersion,
					dirty: true,
				};
			}
			if (!result.conflict.serverContent) continue;
			const existingNames = updated
				.filter((f) => f.deletedAt === null)
				.map((f) => f.name);

			const copy = createConflictCopy(
				result.conflict.serverContent,
				result.conflict.serverName,
				existingNames,
			);
			// Dedup: skip if same name+content already exists
			const alreadyExists = updated.some(
				(f) => f.name === copy.name && f.content === copy.content,
			);
			if (alreadyExists) continue;

			conflictFiles.push(copy);
			updated.push(copy);
			newDirty.push(copy.id);
		}
	}

	return { updated, conflictFiles, newDirty };
}

/**
 * Reconcile pull results against current files.
 */
export function reconcilePullResults(
	files: LocalFile[],
	pull: SyncPullResult,
	dirtyFileIds: Set<string>,
): LocalFile[] {
	const updated = [...files];

	for (const serverFile of pull.files) {
		const idx = updated.findIndex((f) => f.id === serverFile.id);

		if (idx >= 0 && !dirtyFileIds.has(serverFile.id)) {
			updated[idx] = {
				...updated[idx],
				name: serverFile.name,
				content: serverFile.content,
				baseVersion: serverFile.version,
				dirty: false,
				updatedAt: serverSecondsToMs(serverFile.updatedAt),
				deletedAt: serverSecondsOrNull(serverFile.deletedAt),
			};
		} else if (idx < 0) {
			updated.push({
				id: serverFile.id,
				name: serverFile.name,
				content: serverFile.content,
				baseVersion: serverFile.version,
				dirty: false,
				createdAt: serverSecondsToMs(serverFile.createdAt),
				updatedAt: serverSecondsToMs(serverFile.updatedAt),
				deletedAt: serverSecondsOrNull(serverFile.deletedAt),
			});
		}
	}

	return updated;
}
