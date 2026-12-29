<script lang="ts">
	import type { SyncStatus } from '$lib/workspace/types';

	let { status = 'idle' as SyncStatus, pendingCount = 0 }: {
		status?: SyncStatus;
		pendingCount?: number;
	} = $props();

	const labels: Record<SyncStatus, string> = {
		idle: 'Saved',
		syncing: 'Saving...',
		offline: 'Offline',
		error: 'Sync error',
	};
</script>

{#if status !== 'idle' || pendingCount > 0}
	<div class="sync-status" data-status={status} aria-live="polite" role="status">
		<span class="dot" aria-hidden="true"></span>
		<span class="label">{labels[status]}</span>
	</div>
{/if}

<style>
	.sync-status {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-size: var(--text-xs);
		padding: var(--space-1) var(--space-2);
		color: var(--text-tertiary);
	}
	.dot {
		width: var(--space-2);
		height: var(--space-2);
		border-radius: 50%;
		background: currentColor;
	}
	[data-status="idle"] .dot {
		background: var(--success);
	}
	[data-status="syncing"] .dot {
		background: var(--link);
		animation: pulse 1s infinite;
	}
	[data-status="offline"] .dot {
		background: var(--warning);
	}
	[data-status="error"] .dot {
		background: var(--error);
	}
	@keyframes pulse {
		0%, 100% { opacity: 1; }
		50% { opacity: 0.3; }
	}
</style>
