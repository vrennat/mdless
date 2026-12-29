import type { LocalFile, Tab } from './types';

let _counter = 0;
function uid(): string {
	_counter++;
	if (typeof crypto !== 'undefined' && crypto.randomUUID) {
		return crypto.randomUUID();
	}
	return `file-${Date.now()}-${_counter}`;
}

export function createNewFile(name = 'untitled.md'): LocalFile {
	const now = Date.now();
	return {
		id: uid(),
		name,
		content: '',
		baseVersion: 0,
		dirty: true,
		createdAt: now,
		updatedAt: now,
		deletedAt: null,
	};
}

export function renameFile(file: LocalFile, newName: string): LocalFile {
	return {
		...file,
		name: newName,
		dirty: true,
		updatedAt: Date.now(),
	};
}

export function openTab(tabs: Tab[], file: LocalFile): Tab[] {
	const existing = tabs.find((t) => t.fileId === file.id);
	if (existing) return tabs;
	return [...tabs, { id: uid(), fileId: file.id, name: file.name }];
}

export function closeTab(tabs: Tab[], tabId: string): Tab[] {
	return tabs.filter((t) => t.id !== tabId);
}

export function reorderTab(tabs: Tab[], fromIndex: number, toIndex: number): Tab[] {
	if (
		fromIndex < 0 || fromIndex >= tabs.length ||
		toIndex < 0 || toIndex >= tabs.length ||
		fromIndex === toIndex
	) {
		return tabs;
	}
	const copy = [...tabs];
	const [moved] = copy.splice(fromIndex, 1);
	copy.splice(toIndex, 0, moved);
	return copy;
}

export function moveTabLeft(tabs: Tab[], tabId: string): Tab[] {
	const idx = tabs.findIndex((t) => t.id === tabId);
	if (idx <= 0) return tabs;
	return reorderTab(tabs, idx, idx - 1);
}

export function moveTabRight(tabs: Tab[], tabId: string): Tab[] {
	const idx = tabs.findIndex((t) => t.id === tabId);
	if (idx < 0 || idx >= tabs.length - 1) return tabs;
	return reorderTab(tabs, idx, idx + 1);
}

export function conflictCopyName(existingNames: string[], baseName: string): string {
	const nameWithoutExt = baseName.replace(/\.md$/i, '');
	const ext = baseName.endsWith('.md') ? '.md' : '';

	if (!existingNames.includes(baseName)) return baseName;

	let counter = 1;
	while (counter < 1000) {
		const candidate = `${nameWithoutExt} (${counter})${ext}`;
		if (!existingNames.includes(candidate)) return candidate;
		counter++;
	}

	return `${nameWithoutExt} (${Date.now()})${ext}`;
}
