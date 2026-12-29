<script lang="ts">
	import { tick } from 'svelte';
	import type { LocalFile } from '$lib/workspace/types';

	let {
		files = [] as LocalFile[],
		activeFileId = null as string | null,
		sidebarOpen = true,
		onCreate,
		onOpen,
		onRename,
		onDelete,
		onImport,
		onClose,
	}: {
		files: LocalFile[];
		activeFileId: string | null;
		sidebarOpen: boolean;
		onCreate?: () => void;
		onOpen?: (fileId: string) => void;
		onRename?: (fileId: string, newName: string) => void;
		onDelete?: (fileId: string) => void;
		onImport?: () => void;
		onClose?: () => void;
	} = $props();

	let searchQuery = $state('');
	let renamingFileId = $state<string | null>(null);
	let renameValue = $state('');
	let renameInput = $state<HTMLInputElement | undefined>();
	let confirmingDelete = $state<string | null>(null);

	let sortedFiles = $derived.by(() => {
		const q = searchQuery.toLowerCase();
		return [...files]
			.filter((f) => f.deletedAt === null && (q === '' || f.name.toLowerCase().includes(q)))
			.sort((a, b) => b.updatedAt - a.updatedAt);
	});

	async function startRename(fileId: string, currentName: string): Promise<void> {
		renamingFileId = fileId;
		renameValue = currentName;
		await tick();
		renameInput?.focus();
	}

	function commitRename(fileId: string): void {
		const trimmed = renameValue.trim();
		if (trimmed && trimmed.length > 0) {
			onRename?.(fileId, trimmed.endsWith('.md') ? trimmed : trimmed + '.md');
		}
		renamingFileId = null;
		renameValue = '';
	}

	function cancelRename(): void {
		renamingFileId = null;
		renameValue = '';
	}

	function startDelete(fileId: string): void {
		confirmingDelete = fileId;
	}

	function confirmDelete(fileId: string): void {
		onDelete?.(fileId);
		confirmingDelete = null;
	}

	function cancelDelete(): void {
		confirmingDelete = null;
	}

	function handleFileKeydown(e: KeyboardEvent, fileId: string): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			onOpen?.(fileId);
		}
	}

	function handleRenameKeydown(e: KeyboardEvent): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			if (renamingFileId) commitRename(renamingFileId);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			cancelRename();
		}
	}
</script>

{#if sidebarOpen}
	<aside class="file-sidebar" aria-label="File explorer">
		<div class="sidebar-header">
			<span class="sidebar-title">Files</span>
			<div class="sidebar-actions">
				<button class="sidebar-btn" onclick={() => onCreate?.()} aria-label="New file" title="New file">
					<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>
					</svg>
				</button>
				<button class="sidebar-btn" onclick={() => onImport?.()} aria-label="Import file" title="Import markdown file">
					<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line>
					</svg>
				</button>
				<button class="sidebar-btn sidebar-close-btn" onclick={() => onClose?.()} aria-label="Close sidebar" title="Close sidebar">
					<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
					</svg>
				</button>
			</div>
		</div>

		<div class="sidebar-search" role="search">
			<input
				type="text"
				placeholder="Search files..."
				bind:value={searchQuery}
				aria-label="Search files"
				class="search-input"
			/>
		</div>

		<div class="sidebar-file-list" role="list" aria-label="File list">
			{#each sortedFiles as file (file.id)}
				<div
					class="file-item"
					class:active={file.id === activeFileId}
					role="listitem"
				>
					{#if renamingFileId === file.id}
						<div class="rename-input-wrapper">
							<input
								type="text"
								bind:value={renameValue}
								onkeydown={handleRenameKeydown}
								onblur={() => commitRename(file.id)}
								bind:this={renameInput}
								class="rename-input"
								aria-label="Rename file"
							/>
						</div>
					{:else if confirmingDelete === file.id}
						<div class="delete-confirm">
							<span class="delete-text">Delete {file.name}?</span>
							<button class="confirm-yes" onclick={() => confirmDelete(file.id)}>Delete</button>
							<button class="confirm-no" onclick={cancelDelete}>Cancel</button>
						</div>
					{:else}
						<button
							class="file-button"
							onclick={() => onOpen?.(file.id)}
							onkeydown={(e) => handleFileKeydown(e, file.id)}
							ondblclick={() => startRename(file.id, file.name)}
							aria-current={file.id === activeFileId ? 'true' : undefined}
							title={file.name}
						>
							<svg class="file-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
								<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>
							</svg>
							<span class="file-name">{file.name}</span>
						</button>
						<button
							class="file-context-btn"
							onclick={() => startRename(file.id, file.name)}
							aria-label="Rename {file.name}"
							title="Rename"
						>
							<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
								<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
							</svg>
						</button>
						<button
							class="file-delete-btn"
							onclick={() => startDelete(file.id)}
							aria-label="Delete {file.name}"
							title="Delete"
						>
							<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
								<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
							</svg>
						</button>
					{/if}
				</div>
			{/each}

			{#if sortedFiles.length === 0}
				<div class="empty-state">
					{#if searchQuery}
						<span>No files match "{searchQuery}"</span>
					{:else}
						<span>No files yet. Create one to get started.</span>
						<button class="empty-create-btn" onclick={() => onCreate?.()}>Create new file</button>
					{/if}
				</div>
			{/if}
		</div>
	</aside>
{/if}

<style>
	.file-sidebar {
		display: flex;
		flex-direction: column;
		width: 240px;
		min-width: 240px;
		background: var(--bg-surface);
		border-right: 1px solid var(--border);
		overflow: hidden;
		font-size: var(--text-sm);
	}

	.sidebar-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--border);
		flex-shrink: 0;
	}

	.sidebar-title {
		font-weight: 600;
		color: var(--text-primary);
		font-size: var(--text-xs);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.sidebar-actions {
		display: flex;
		gap: 2px;
	}

	.sidebar-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		border: none;
		background: transparent;
		color: var(--text-tertiary);
		cursor: pointer;
		border-radius: var(--radius-sm);
		padding: 0;
		transition: color var(--transition-fast), background var(--transition-fast);
	}

	.sidebar-btn:hover {
		color: var(--text-primary);
		background: var(--bg-elevated);
	}

	.sidebar-close-btn {
		margin-left: 4px;
	}

	.sidebar-search {
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--border);
		flex-shrink: 0;
	}

	.search-input {
		width: 100%;
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		color: var(--text-primary);
		font-size: var(--text-xs);
		font-family: inherit;
		outline: none;
		transition: border-color var(--transition-fast);
	}

	.search-input:focus {
		border-color: var(--border-focus);
	}

	.search-input::placeholder {
		color: var(--text-tertiary);
	}

	.sidebar-file-list {
		flex: 1;
		overflow-y: auto;
		padding: var(--space-1) 0;
	}

	.file-item {
		display: flex;
		align-items: center;
		padding: 2px var(--space-3);
		gap: 2px;
		min-height: 28px;
	}

	.file-item.active {
		background: var(--bg-elevated);
	}

	.file-item:hover {
		background: var(--bg-elevated);
	}

	.file-button {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex: 1;
		min-width: 0;
		padding: 2px var(--space-1);
		border: none;
		background: transparent;
		color: var(--text-secondary);
		cursor: pointer;
		font-size: var(--text-xs);
		font-family: inherit;
		text-align: left;
		border-radius: var(--radius-sm);
		overflow: hidden;
	}

	.file-button:hover {
		color: var(--text-primary);
	}

	.file-icon {
		flex-shrink: 0;
		color: var(--text-tertiary);
	}

	.file-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.file-context-btn,
	.file-delete-btn {
		display: none;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		border: none;
		background: transparent;
		color: var(--text-tertiary);
		cursor: pointer;
		border-radius: var(--radius-sm);
		padding: 0;
		flex-shrink: 0;
		transition: color var(--transition-fast);
	}

	.file-item:hover .file-context-btn,
	.file-item:hover .file-delete-btn {
		display: flex;
	}

	.file-context-btn:hover,
	.file-delete-btn:hover {
		color: var(--text-primary);
		background: var(--bg-elevated);
	}

	.rename-input-wrapper {
		flex: 1;
		min-width: 0;
	}

	.rename-input {
		width: 100%;
		padding: 1px var(--space-1);
		border: 1px solid var(--border-focus);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		color: var(--text-primary);
		font-size: var(--text-xs);
		font-family: inherit;
		outline: none;
	}

	.delete-confirm {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		flex: 1;
		font-size: var(--text-xs);
	}

	.delete-text {
		color: var(--text-secondary);
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.confirm-yes,
	.confirm-no {
		padding: 1px var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: var(--text-xs);
		cursor: pointer;
		font-family: inherit;
		background: var(--bg-elevated);
		color: var(--text-secondary);
		transition: background var(--transition-fast);
	}

	.confirm-yes:hover {
		background: var(--error);
		color: var(--bg-primary);
		border-color: var(--error);
	}

	.confirm-no:hover {
		background: var(--bg-elevated);
		color: var(--text-primary);
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-8) var(--space-4);
		color: var(--text-tertiary);
		font-size: var(--text-xs);
		text-align: center;
	}

	.empty-create-btn {
		padding: var(--space-1) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-elevated);
		color: var(--text-secondary);
		cursor: pointer;
		font-size: var(--text-xs);
		font-family: inherit;
		transition: background var(--transition-fast), color var(--transition-fast);
	}

	.empty-create-btn:hover {
		background: var(--accent);
		color: var(--accent-text);
		border-color: var(--accent);
	}
</style>
