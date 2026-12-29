<script lang="ts">
	import { toasts } from '$lib/stores/toast';
	import { fly, fade } from 'svelte/transition';
	import { flip } from 'svelte/animate';

	const icons: Record<string, string> = {
		success: '✓',
		error: '✕',
		warning: '⚠',
		info: 'ℹ'
	};
</script>

<div class="toast-container" role="region" aria-live="polite" aria-label="Notifications">
	{#each $toasts as toast (toast.id)}
		<div
			class="toast toast-{toast.type}"
			animate:flip={{ duration: 200 }}
			in:fly={{ y: 20, duration: 200 }}
			out:fade={{ duration: 150 }}
			role="alert"
		>
			<span class="toast-icon">{icons[toast.type]}</span>
			<span class="toast-message">{toast.message}</span>
			<button
				class="toast-dismiss"
				onclick={() => toasts.remove(toast.id)}
				aria-label="Dismiss notification"
			>
				×
			</button>
		</div>
	{/each}
</div>

<style>
	.toast-container {
		position: fixed;
		bottom: var(--space-4);
		right: var(--space-4);
		z-index: 1000;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		pointer-events: none;
	}

	.toast {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-lg);
		pointer-events: auto;
		max-width: 360px;
		font-size: var(--text-sm);
	}

	.toast-icon {
		flex-shrink: 0;
		width: 1.25rem;
		height: 1.25rem;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		font-size: 0.75rem;
		font-weight: 600;
	}

	.toast-success .toast-icon {
		background: var(--success);
		color: var(--bg-primary);
	}

	.toast-error .toast-icon {
		background: var(--error);
		color: var(--bg-primary);
	}

	.toast-warning .toast-icon {
		background: var(--warning);
		color: var(--bg-primary);
	}

	.toast-info .toast-icon {
		background: var(--link);
		color: var(--bg-primary);
	}

	.toast-message {
		flex: 1;
		color: var(--text-primary);
	}

	.toast-dismiss {
		flex-shrink: 0;
		background: none;
		border: none;
		color: var(--text-tertiary);
		cursor: pointer;
		font-size: 1.25rem;
		line-height: 1;
		padding: 0;
		width: 1.5rem;
		height: 1.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-sm);
		transition: all var(--transition-fast);
	}

	.toast-dismiss:hover {
		background: var(--bg-surface);
		color: var(--text-primary);
	}

	@media (max-width: 640px) {
		.toast-container {
			left: var(--space-3);
			right: var(--space-3);
			bottom: var(--space-3);
		}

		.toast {
			max-width: none;
		}
	}
</style>
