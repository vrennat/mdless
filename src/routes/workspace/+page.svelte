<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { toasts } from '$lib/stores/toast';
	import * as db from '$lib/workspace/db';
	import { AutosaveScheduler } from '$lib/workspace/autosave';
	import { savePreferences } from '$lib/workspace/preferences';
	import { renameFile, closeTab } from '$lib/workspace/state';
	import type { LocalFile, Tab, SyncStatus as SyncStatusType } from '$lib/workspace/types';
	import { SyncEngine } from '$lib/workspace/sync';
	import {
		initWorkspace,
		uniqueName,
		reconcilePushResults,
		reconcilePullResults,
	} from './workspace-utils';
	import CodeEditor from '$lib/components/workspace/CodeEditor.svelte';
	import TabBar from '$lib/components/workspace/TabBar.svelte';
	import SyncStatus from '$lib/components/workspace/SyncStatus.svelte';
	import OfflineBanner from '$lib/components/workspace/OfflineBanner.svelte';
	import FileSidebar from '$lib/components/workspace/FileSidebar.svelte';

	const MAX_SHARE_BYTES = 256 * 1024;

	let { data } = $props();

	let account = $derived(data.account);
	let isAuthenticated = $derived(account !== null && account !== undefined);

	// --- Core state ---
	let idbAvailable = $state(false);
	let idbError = $state<string | null>(null);
	let files = $state<LocalFile[]>([]);
	let tabs = $state<Tab[]>([]);
	let activeFileId = $state<string | null>(null);
	let dirtyFileIds = $state<Set<string>>(new Set());
	let syncStatus = $state<SyncStatusType>('idle');
	let isOnline = $state(true);
	let sidebarOpen = $state(true);
	let isSharing = $state(false);

	let loadError = $state<string | null>(null);
	let loading = $state(true);

	// --- Sync ---
	let syncEngine = $state<SyncEngine | null>(null);
	let activeSync: Promise<void> | null = null;
	let syncPending = false;
	let syncTimer: ReturnType<typeof setTimeout> | undefined;

	// --- Derived ---
	let activeFile = $derived.by(() => {
		if (!activeFileId) return null;
		return files.find((f) => f.id === activeFileId) ?? null;
	});

	let fileMap = $derived(new Map(files.map((f) => [f.id, f])));

	let activeTabId = $derived.by(() => {
		if (!activeFileId) return '';
		const tab = tabs.find((t) => t.fileId === activeFileId);
		return tab?.id ?? '';
	});

	let statusText = $derived.by(() => {
		if (!activeFile) return '';
		const content = activeFile.content;
		const bytes = new TextEncoder().encode(content).length;
		const words = content.trim() ? content.trim().split(/\s+/).length : 0;
		let parts = [`${bytes} B`, `${words} words`];
		if (bytes > 1024) parts[0] = `${(bytes / 1024).toFixed(1)} KB`;
		if (dirtyFileIds.has(activeFile.id)) {
			parts.push(isAuthenticated ? 'Pending sync' : 'Saved locally');
		}
		return parts.join('  |  ');
	});

	// --- Autosave ---
	const autosaver = new AutosaveScheduler(400, 3);
	autosaver.onError = (fileId: string, error: Error) => {
		idbError = `Failed to save "${fileMap.get(fileId)?.name ?? fileId}": ${error.message}`;
	};

	// --- Sync engine init ---
	$effect(() => {
		if (!browser || !isAuthenticated) return;
		syncEngine = new SyncEngine(window.location.origin);
	});

	// === Lifecycle ===

	onMount(() => {
		if (!browser) return;

		isOnline = navigator.onLine;

		const reportLocalSaveFailure = (cause: unknown): void => {
			idbError = cause instanceof Error ? cause.message : 'Failed to save files locally';
		};
		const flushLocal = (): void => {
			void autosaver.flushAll().catch(reportLocalSaveFailure);
		};
		const onlineHandler = (): void => {
			isOnline = true;
			if (isAuthenticated) void triggerSync();
		};
		const offlineHandler = (): void => {
			isOnline = false;
			syncStatus = 'offline';
		};
		const visibilityHandler = (): void => {
			if (document.visibilityState === 'hidden') flushLocal();
			else if (isAuthenticated) void triggerSync();
		};
		const pagehideHandler = (): void => flushLocal();

		window.addEventListener('online', onlineHandler);
		window.addEventListener('offline', offlineHandler);
		document.addEventListener('visibilitychange', visibilityHandler);
		window.addEventListener('pagehide', pagehideHandler);
		void loadWorkspace();

		return () => {
			window.removeEventListener('online', onlineHandler);
			window.removeEventListener('offline', offlineHandler);
			document.removeEventListener('visibilitychange', visibilityHandler);
			window.removeEventListener('pagehide', pagehideHandler);
			if (syncTimer) clearTimeout(syncTimer);
			autosaver.destroy();
		};
	});

	$effect(() => {
		if (loading) return;
		savePreferences({
			activeTabIds: tabs.map((t) => t.fileId),
			activeFileId,
			showPreview: true,
		});
	});

	// === Load workspace ===

	async function loadWorkspace(): Promise<void> {
		const available = await db.canUseIndexedDB();
		idbAvailable = available;

		if (!available) {
			idbError = 'Local storage is not available. Your files may not be saved.';
			loadError = 'Storage unavailable';
			loading = false;
			return;
		}

		try {
			const result = await initWorkspace(idbAvailable);
			files = result.files;
			dirtyFileIds = new Set(result.files.filter((file) => file.dirty).map((file) => file.id));
			tabs = result.tabs;
			activeFileId = result.activeFileId;

			if (isAuthenticated) await triggerSync();
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Unknown error loading workspace';
			idbError = msg;
			loadError = msg;
		} finally {
			loading = false;
		}
	}

	// === Sync ===

	function scheduleCloudSync(): void {
		if (!isAuthenticated || !isOnline) return;
		if (syncTimer) clearTimeout(syncTimer);
		syncTimer = setTimeout(() => void triggerSync(), 1200);
	}

	async function performSync(): Promise<void> {
		if (!syncEngine) return;
		syncStatus = 'syncing';
		const localMap = new Map(files.map((file) => [file.id, file]));
		const result = await syncEngine.sync(localMap);
		const { updated: afterPush, conflictFiles } = reconcilePushResults(files, result.pushed);
		const dirtyAfterPush = new Set(afterPush.filter((file) => file.dirty).map((file) => file.id));
		const afterPull = reconcilePullResults(afterPush, result.pulled, dirtyAfterPush);

		// Commit reconciled state locally before exposing it or clearing pending markers.
		await Promise.all(afterPull.map((file) => db.putFile(file)));
		files = afterPull;
		dirtyFileIds = new Set(afterPull.filter((file) => file.dirty).map((file) => file.id));
		for (const conflictFile of conflictFiles) {
			if (!tabs.some((tab) => tab.fileId === conflictFile.id)) {
				tabs = [...tabs, { id: crypto.randomUUID(), fileId: conflictFile.id, name: conflictFile.name }];
			}
		}
		syncStatus = isOnline ? 'idle' : 'offline';
	}

	async function triggerSync(): Promise<void> {
		if (!isAuthenticated || !syncEngine || !isOnline) {
			if (!isOnline) syncStatus = 'offline';
			return;
		}
		if (activeSync) {
			syncPending = true;
			await activeSync;
			return;
		}

		activeSync = performSync();
		try {
			await activeSync;
		} catch (cause) {
			syncStatus = 'error';
			idbError = cause instanceof Error ? `Sync failed: ${cause.message}` : 'Sync failed';
		} finally {
			activeSync = null;
		}

		if (syncPending) {
			syncPending = false;
			await triggerSync();
		}
	}

	// === File operations ===

	async function handleCreateFile(): Promise<void> {
		if (!idbAvailable) { toasts.error('Cannot create file: storage unavailable'); return; }
		const existingNames = files.filter((f) => f.deletedAt === null).map((f) => f.name);
		const file = { ...createFile('untitled.md'), name: uniqueName('untitled.md', existingNames) };
		try {
			await db.putFile(file);
			files = [...files, file];
			dirtyFileIds = new Set(dirtyFileIds).add(file.id);
			tabs = [...tabs, { id: crypto.randomUUID(), fileId: file.id, name: file.name }];
			activeFileId = file.id;
			scheduleCloudSync();
		} catch (err) {
			toasts.error(err instanceof Error ? err.message : 'Failed to create file');
		}
	}

	function handleOpenFile(fileId: string): void {
		const file = fileMap.get(fileId);
		if (!file) return;
		if (!tabs.some((t) => t.fileId === fileId)) {
			tabs = [...tabs, { id: crypto.randomUUID(), fileId: file.id, name: file.name }];
		}
		activeFileId = file.id;
	}

	async function handleRenameFile(fileId: string, newName: string): Promise<void> {
		const file = fileMap.get(fileId);
		if (!file) return;
		const renamed = renameFile(file, newName);
		try {
			await db.putFile(renamed);
			files = files.map((f) => f.id === fileId ? renamed : f);
			dirtyFileIds = new Set(dirtyFileIds).add(fileId);
			tabs = tabs.map((t) => t.fileId === fileId ? { ...t, name: renamed.name } : t);
			scheduleCloudSync();
		} catch (err) {
			toasts.error(err instanceof Error ? err.message : 'Failed to rename file');
		}
	}

	async function handleDeleteFile(fileId: string): Promise<void> {
		const file = fileMap.get(fileId);
		if (!file) return;
		try {
			await db.softDeleteFile(fileId);
			tabs = tabs.filter((t) => t.fileId !== fileId);
			const updated = { ...file, deletedAt: Date.now(), updatedAt: Date.now(), dirty: true };
			files = files.map((f) => f.id === fileId ? updated : f);
			dirtyFileIds = new Set(dirtyFileIds).add(fileId);
			scheduleCloudSync();
			if (activeFileId === fileId) {
				activeFileId = tabs.length > 0 ? tabs[0].fileId : null;
			}
		} catch (err) {
			toasts.error(err instanceof Error ? err.message : 'Failed to delete file');
		}
	}

	async function handleImportFile(): Promise<void> {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = '.md,.markdown,.txt,text/markdown';
		input.addEventListener('change', async () => {
			const file = input.files?.[0];
			if (!file) return;
			const content = await file.text();
			const fileName = file.name.endsWith('.md') ? file.name : file.name + '.md';
			const existingNames = files.filter((f) => f.deletedAt === null).map((f) => f.name);
			const safeName = uniqueName(fileName, existingNames);
			const localFile: LocalFile = { ...createFile(safeName), content, dirty: true };
			try {
				await db.putFile(localFile);
				files = [...files, localFile];
				dirtyFileIds = new Set(dirtyFileIds).add(localFile.id);
				tabs = [...tabs, { id: crypto.randomUUID(), fileId: localFile.id, name: localFile.name }];
				activeFileId = localFile.id;
				scheduleCloudSync();
				toasts.success('Imported "' + safeName + '"');
			} catch (err) {
				toasts.error(err instanceof Error ? err.message : 'Failed to import file');
			}
		});
		input.click();
	}

	// === Editor changes ===

	function handleEditorChange(value: string): void {
		if (!activeFileId) return;
		const idx = files.findIndex((f) => f.id === activeFileId);
		if (idx < 0) return;
		const updated = { ...files[idx], content: value, updatedAt: Date.now(), dirty: true };
		files = files.map((f, i) => i === idx ? updated : f);
		dirtyFileIds = new Set(dirtyFileIds).add(activeFileId);
		autosaver.schedule(updated);
		scheduleCloudSync();
	}

	// === Tab ops ===

	function handleTabSelect(tabId: string): void {
		void autosaver.flushAll().catch((cause: unknown) => {
			idbError = cause instanceof Error ? cause.message : 'Failed to save files locally';
		});
		const tab = tabs.find((t) => t.id === tabId);
		if (tab) activeFileId = tab.fileId;
	}

	function handleTabClose(tabId: string): void {
		void autosaver.flushAll().catch((cause: unknown) => {
			idbError = cause instanceof Error ? cause.message : 'Failed to save files locally';
		});
		const tab = tabs.find((t) => t.id === tabId);
		if (!tab) return;
		tabs = closeTab(tabs, tabId);
		if (tab.fileId === activeFileId) {
			activeFileId = tabs.length > 0 ? tabs[0].fileId : null;
		}
	}

	// === Keyboard shortcuts ===

	function isTypingInput(target: EventTarget | null): boolean {
		const el = target as HTMLElement | null;
		return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
	}

	function handleKeydown(e: KeyboardEvent): void {
		if (isTypingInput(e.target)) return;
		const mod = e.metaKey || e.ctrlKey;

		if (mod && e.key === 'n') { e.preventDefault(); handleCreateFile(); }
		else if (mod && e.key === 's') {
			e.preventDefault();
			autosaver.flushAll().then(() => {
				if (isAuthenticated && syncEngine) void triggerSync();
				toasts.success('Saved');
			});
		} else if (mod && e.key === 'w') { e.preventDefault(); if (activeTabId) handleTabClose(activeTabId); }
		else if (mod && e.key >= '1' && e.key <= '9') {
			e.preventDefault();
			const idx = parseInt(e.key) - 1;
			if (idx < tabs.length) handleTabSelect(tabs[idx].id);
		}
	}

	// === Share ===

	async function handleShare(): Promise<void> {
		if (!activeFile || isSharing) return;
		if (!activeFile.content.trim()) {
			toasts.info('Add content before sharing');
			return;
		}
		if (new TextEncoder().encode(activeFile.content).length > MAX_SHARE_BYTES) {
			toasts.error('File exceeds the 256 KB public sharing limit');
			return;
		}

		isSharing = true;
		try {
			const response = await fetch('/api/link', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ content: activeFile.content }),
			});
			if (!response.ok) {
				const errorBody = (await response.json().catch(() => null)) as { message?: string } | null;
				throw new Error(errorBody?.message ?? 'Failed to create share link');
			}
			const result = (await response.json()) as { url: string };
			await navigator.clipboard.writeText(result.url);
			toasts.success('Public snapshot link copied');
		} catch (cause) {
			toasts.error(cause instanceof Error ? cause.message : 'Failed to share file');
		} finally {
			isSharing = false;
		}
	}

	function createFile(name: string): LocalFile {
		return { id: crypto.randomUUID(), name, content: '', baseVersion: 0, dirty: true, createdAt: Date.now(), updatedAt: Date.now(), deletedAt: null };
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>Workspace -- mdless</title>
	<meta property="og:title" content="mdless Workspace" />
</svelte:head>

<div class="workspace-layout">
	<OfflineBanner visible={!isOnline} />

	{#if idbError}
		<div class="workspace-error" role="alert">{idbError}</div>
	{/if}

	<div class="workspace-topbar">
		<button class="topbar-btn" onclick={() => { sidebarOpen = !sidebarOpen; }} aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'} title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}>
			<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
		</button>
		{#if tabs.length > 1}
			<TabBar {tabs} activeTabId={activeTabId} onSelect={handleTabSelect} onClose={handleTabClose} onAdd={handleCreateFile} dirtyFiles={dirtyFileIds} />
		{:else}
			<div class="single-file-spacer"></div>
		{/if}
		<div class="topbar-right">
			{#if !isAuthenticated}<span class="local-badge" title="Sign in to enable cloud sync">Local only</span>{/if}
			<SyncStatus status={syncStatus} pendingCount={isAuthenticated ? dirtyFileIds.size : 0} />
		</div>
	</div>

	<div class="workspace-main">
		<FileSidebar {files} {activeFileId} {sidebarOpen} onCreate={handleCreateFile} onOpen={handleOpenFile} onRename={handleRenameFile} onDelete={handleDeleteFile} onImport={handleImportFile} onClose={() => { sidebarOpen = false; }} />
		<div class="workspace-editor">
			{#if activeFile}
				{#key activeFile.id}
					<CodeEditor content={activeFile.content} onChange={handleEditorChange} />
				{/key}
			{:else if !loading}
				<div class="workspace-empty">
					<p class="empty-title">No file open</p>
					<p class="empty-subtitle">Select a file from the sidebar or create a new one</p>
					<button class="empty-action-btn" onclick={handleCreateFile}>Create new file</button>
				</div>
			{:else}
				<div class="workspace-loading" aria-label="Loading workspace">
					<div class="loading-spinner"></div>
					<p>Loading workspace...</p>
				</div>
			{/if}
		</div>
	</div>

	<div class="workspace-statusbar">
		<span class="statusbar-left">{#if activeFile}<span class="statusbar-file">{activeFile.name}</span>{/if}</span>
		<span class="statusbar-center">{statusText}</span>
		<span class="statusbar-right">
			{#if activeFile}
				<button class="statusbar-btn share-btn" onclick={handleShare} disabled={isSharing} aria-label="Create public link" title="Publish an immutable copy">
					<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg> {isSharing ? 'Sharing...' : 'Create public link'}
				</button>
			{/if}
		</span>
	</div>
</div>

<style>
	.workspace-layout { display: flex; flex-direction: column; height: calc(100dvh - 54px); overflow: hidden; background: var(--bg-primary); color: var(--text-primary); }
	.workspace-error { background: var(--error); color: var(--bg-primary); padding: var(--space-2) var(--space-4); font-size: var(--text-sm); text-align: center; }
	.workspace-topbar { display: flex; align-items: center; background: var(--tab-bar-bg, var(--bg-surface)); border-bottom: 1px solid var(--border); flex-shrink: 0; height: 36px; }
	.topbar-btn { display: flex; align-items: center; justify-content: center; width: 32px; height: 100%; border: none; background: transparent; color: var(--text-tertiary); cursor: pointer; flex-shrink: 0; transition: color var(--transition-fast), background var(--transition-fast); }
	.topbar-btn:hover { color: var(--text-primary); background: var(--bg-elevated); }
	.single-file-spacer { flex: 1; }
	.topbar-right { display: flex; align-items: center; gap: var(--space-2); padding-right: var(--space-3); flex-shrink: 0; }
	.local-badge { font-size: 11px; padding: 2px 6px; border-radius: var(--radius-sm); background: var(--bg-elevated); color: var(--text-tertiary); white-space: nowrap; }
	.workspace-main { display: flex; flex: 1; overflow: hidden; }
	.workspace-editor { flex: 1; overflow: hidden; min-width: 0; }
	.workspace-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: var(--space-3); padding: var(--space-8); text-align: center; }
	.empty-title { font-size: var(--text-lg); font-weight: 600; color: var(--text-secondary); }
	.empty-subtitle { font-size: var(--text-sm); color: var(--text-tertiary); max-width: 280px; }
	.empty-action-btn { padding: var(--space-2) var(--space-4); border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-elevated); color: var(--text-secondary); cursor: pointer; font-size: var(--text-sm); font-family: inherit; transition: background var(--transition-fast), color var(--transition-fast); }
	.empty-action-btn:hover { background: var(--accent); color: var(--accent-text); border-color: var(--accent); }
	.workspace-loading { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: var(--space-3); color: var(--text-tertiary); font-size: var(--text-sm); }
	.loading-spinner { width: 24px; height: 24px; border: 2px solid var(--border); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.8s linear infinite; }
	@keyframes spin { to { transform: rotate(360deg); } }
	.workspace-statusbar { display: flex; align-items: center; justify-content: space-between; padding: 0 var(--space-3); height: 24px; background: var(--bg-surface); border-top: 1px solid var(--border); font-size: 11px; color: var(--text-tertiary); flex-shrink: 0; }
	.statusbar-left, .statusbar-center, .statusbar-right { display: flex; align-items: center; gap: var(--space-2); }
	.statusbar-left { flex: 1; min-width: 0; }
	.statusbar-center { flex: 0 1 auto; text-align: center; color: var(--text-tertiary); }
	.statusbar-right { flex: 1; justify-content: flex-end; }
	.statusbar-file { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 200px; }
	.statusbar-btn { display: inline-flex; align-items: center; gap: 4px; padding: 2px var(--space-2); border: none; background: transparent; color: var(--text-tertiary); cursor: pointer; font-size: 11px; font-family: inherit; border-radius: var(--radius-sm); transition: color var(--transition-fast), background var(--transition-fast); }
	.statusbar-btn:hover { color: var(--text-primary); background: var(--bg-elevated); }
	.statusbar-btn:disabled { cursor: wait; opacity: 0.65; }
	.share-btn:hover { color: var(--link); }
	@media (max-width: 768px) {
		.workspace-main { flex-direction: column; }
		.workspace-editor { height: 100%; }
	}
</style>
