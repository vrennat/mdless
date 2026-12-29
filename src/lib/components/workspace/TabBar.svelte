<script lang="ts">
	import type { Tab } from '$lib/workspace/types';

	let {
		tabs = [] as Tab[],
		activeTabId = '' as string,
		onSelect,
		onClose,
		onAdd,
		dirtyFiles = new Set<string>(),
	}: {
		tabs: Tab[];
		activeTabId: string;
		onSelect?: (tabId: string) => void;
		onClose?: (tabId: string) => void;
		onAdd?: () => void;
		dirtyFiles?: Set<string>;
	} = $props();

	let tablistEl = $state<HTMLDivElement | undefined>();

	function focusTab(tabId: string): void {
		const tabEl = tablistEl?.querySelector(`[data-tab-id="${tabId}"]`) as HTMLElement | null;
		tabEl?.focus();
	}

	function handleKeydown(e: KeyboardEvent) {
		const target = e.target as HTMLElement | null;
		if (!target || !target.closest('[role="tab"]')) return;

		const currentIdx = tabs.findIndex((t) => t.id === activeTabId);

		switch (e.key) {
			case 'ArrowRight': {
				e.preventDefault();
				const nextIdx = (currentIdx + 1) % tabs.length;
				onSelect?.(tabs[nextIdx].id);
				focusTab(tabs[nextIdx].id);
				break;
			}
			case 'ArrowLeft': {
				e.preventDefault();
				const prevIdx = (currentIdx - 1 + tabs.length) % tabs.length;
				onSelect?.(tabs[prevIdx].id);
				focusTab(tabs[prevIdx].id);
				break;
			}
			case 'Home': {
				e.preventDefault();
				if (tabs.length > 0) {
					onSelect?.(tabs[0].id);
					focusTab(tabs[0].id);
				}
				break;
			}
			case 'End': {
				e.preventDefault();
				if (tabs.length > 0) {
					onSelect?.(tabs[tabs.length - 1].id);
					focusTab(tabs[tabs.length - 1].id);
				}
				break;
			}
		}
	}
</script>

<div class="tab-bar" role="tablist" aria-label="Open files" bind:this={tablistEl}>
	<div class="tab-list">
		{#each tabs as tab (tab.id)}
			<div class="tab-wrapper" data-tab-id={tab.id}>
				<button
					role="tab"
					aria-selected={tab.id === activeTabId}
					tabindex={tab.id === activeTabId ? 0 : -1}
					onclick={() => onSelect?.(tab.id)}
					title={tab.name}
					class="tab-button"
				>
					<span class="tab-label">
						{tab.name || 'untitled'}
						{#if dirtyFiles.has(tab.fileId)}
							<span class="dirty-dot" aria-label="pending cloud sync">&#8226;</span>
						{/if}
					</span>
				</button>
				<button
					class="tab-close"
					aria-label="Close {tab.name}"
					onclick={(e) => {
						e.stopPropagation();
						onClose?.(tab.id);
					}}
				>
					&times;
				</button>
			</div>
		{/each}
	</div>
	<button class="add-tab" aria-label="New file" onclick={() => onAdd?.()}>
		+
	</button>
</div>

<svelte:window onkeydown={handleKeydown} />

<style>
	.tab-bar {
		display: flex;
		align-items: center;
		background: var(--bg-surface);
		border-bottom: 1px solid var(--border);
		overflow: hidden;
		height: 36px;
		flex-shrink: 0;
	}
	.tab-list {
		display: flex;
		overflow-x: auto;
		scrollbar-width: none;
		flex: 1;
		min-width: 0;
	}
	.tab-list::-webkit-scrollbar {
		display: none;
	}
	.tab-wrapper {
		display: flex;
		align-items: center;
		border-right: 1px solid var(--border);
		flex-shrink: 0;
		min-width: 0;
	}
	.tab-button {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px 4px 4px 8px;
		border: none;
		background: transparent;
		color: var(--text-secondary);
		cursor: pointer;
		font-size: 12px;
		white-space: nowrap;
		user-select: none;
		font-family: inherit;
		line-height: inherit;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tab-wrapper:has(.tab-button[aria-selected="true"]) {
		background: var(--bg-primary);
		border-bottom: 2px solid var(--accent);
	}
	.tab-button[aria-selected="true"] {
		color: var(--text-primary);
	}
	.tab-label {
		display: flex;
		align-items: center;
		gap: 4px;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.dirty-dot {
		color: var(--warning);
		font-size: 14px;
		line-height: 1;
	}
	.tab-close {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		border: none;
		background: transparent;
		color: var(--text-tertiary);
		cursor: pointer;
		border-radius: 2px;
		font-size: 14px;
		line-height: 1;
		padding: 0;
		margin-right: 4px;
		flex-shrink: 0;
	}
	.tab-close:hover {
		background: var(--bg-elevated);
		color: var(--text-primary);
	}
	.add-tab {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 100%;
		border: none;
		background: transparent;
		color: var(--text-secondary);
		cursor: pointer;
		font-size: 16px;
		flex-shrink: 0;
	}
	.add-tab:hover {
		background: var(--bg-elevated);
	}
</style>
