<script lang="ts">
	let { open = $bindable(false), context = 'public' }: { open: boolean; context?: 'public' | 'workspace' } = $props();

	const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.userAgent);
	const modKey = isMac ? '⌘' : 'Ctrl';

	const publicShortcuts = [
		{ keys: [modKey, 'Enter'], description: 'Create link' },
		{ keys: ['Shift', 'N'], description: 'New link' },
		{ keys: ['Shift', 'V'], description: 'New link from clipboard' },
		{ keys: ['['], description: 'Toggle table of contents' },
		{ keys: ['J'], description: 'Next paragraph' },
		{ keys: ['K'], description: 'Previous paragraph' },
		{ keys: ['F'], description: 'Toggle focus mode' },
		{ keys: ['Esc'], description: 'Close menus / dialogs' },
		{ keys: ['?'], description: 'Show keyboard shortcuts' }
	];

	const workspaceShortcuts = [
		{ keys: [modKey, 'N'], description: 'New file' },
		{ keys: [modKey, 'S'], description: 'Save file' },
		{ keys: [modKey, 'W'], description: 'Close tab' },
		{ keys: [modKey, '1–9'], description: 'Switch tabs' },
		{ keys: ['?'], description: 'Show keyboard shortcuts' }
	];

	let shortcuts = $derived(context === 'workspace' ? workspaceShortcuts : publicShortcuts);

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			open = false;
		}
	}

	function handleBackdropClick(event: MouseEvent) {
		if (event.target === event.currentTarget) {
			open = false;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<!-- svelte-ignore a11y_interactive_supports_focus -->
	<div
		class="modal-backdrop"
		role="dialog"
		aria-modal="true"
		aria-labelledby="shortcuts-title"
		onclick={handleBackdropClick}
		onkeydown={handleKeydown}
	>
		<div class="modal">
			<div class="modal-header">
				<h2 id="shortcuts-title">Keyboard Shortcuts</h2>
				<button class="btn btn-ghost btn-icon" onclick={() => (open = false)} aria-label="Close">
					×
				</button>
			</div>
			<div class="modal-body">
				<dl class="shortcuts-list">
					{#each shortcuts as shortcut}
						<div class="shortcut-item">
							<dt class="shortcut-keys">
								{#each shortcut.keys as key, i}
									<kbd>{key}</kbd>
									{#if i < shortcut.keys.length - 1}
										<span class="key-separator">+</span>
									{/if}
								{/each}
							</dt>
							<dd class="shortcut-description">{shortcut.description}</dd>
						</div>
					{/each}
				</dl>
			</div>
		</div>
	</div>
{/if}

<style>
	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.6);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1001;
		padding: var(--space-4);
	}

	.modal {
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-lg);
		max-width: 400px;
		width: 100%;
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-4);
		border-bottom: 1px solid var(--border);
	}

	.modal-header h2 {
		font-size: var(--text-lg);
		margin: 0;
	}

	.modal-body {
		padding: var(--space-4);
	}

	.shortcuts-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.shortcut-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.shortcut-keys {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}

	kbd {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1.75rem;
		height: 1.75rem;
		padding: 0 var(--space-2);
		background: var(--bg-primary);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--text-secondary);
		box-shadow: 0 1px 0 var(--border);
	}

	.key-separator {
		color: var(--text-tertiary);
		font-size: var(--text-xs);
	}

	.shortcut-description {
		color: var(--text-secondary);
		font-size: var(--text-sm);
	}
</style>
