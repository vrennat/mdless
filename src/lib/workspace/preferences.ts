import type { WorkspacePreferences } from './types';

const STORAGE_KEY = 'mdless-workspace-prefs';

const defaultPreferences: WorkspacePreferences = {
	activeTabIds: [],
	activeFileId: null,
	showPreview: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePreferences(raw: unknown): WorkspacePreferences {
	if (!isRecord(raw)) return { ...defaultPreferences };

	const prefs: WorkspacePreferences = { ...defaultPreferences };

	if (
		Array.isArray(raw.activeTabIds) &&
		raw.activeTabIds.every((id: unknown) => typeof id === 'string')
	) {
		prefs.activeTabIds = raw.activeTabIds as string[];
	}

	if (typeof raw.activeFileId === 'string' || raw.activeFileId === null) {
		prefs.activeFileId = raw.activeFileId;
	}

	if (typeof raw.showPreview === 'boolean') {
		prefs.showPreview = raw.showPreview;
	}

	return prefs;
}

function getStorage(): Storage | null {
	if (typeof localStorage === 'undefined') return null;
	return localStorage;
}

export function loadPreferences(): WorkspacePreferences {
	const storage = getStorage();
	if (!storage) return { ...defaultPreferences };

	try {
		const raw = storage.getItem(STORAGE_KEY);
		if (!raw) return { ...defaultPreferences };
		return parsePreferences(JSON.parse(raw));
	} catch {
		return { ...defaultPreferences };
	}
}

export function savePreferences(prefs: WorkspacePreferences): void {
	const storage = getStorage();
	if (!storage) return;

	try {
		storage.setItem(STORAGE_KEY, JSON.stringify(prefs));
	} catch {
		// localStorage full or unavailable — silently fail
	}
}

export function updatePreferences(partial: Partial<WorkspacePreferences>): WorkspacePreferences {
	const current = loadPreferences();
	const updated = { ...current, ...partial };
	savePreferences(updated);
	return updated;
}
