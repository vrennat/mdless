<script lang="ts">
	let { visible = false }: { visible?: boolean } = $props();
</script>

{#if visible}
	<div class="offline-banner" role="alert" aria-live="assertive">
		You are offline. Changes are saved locally and will sync when you reconnect.
	</div>
{/if}

<style>
	.offline-banner {
		position: sticky;
		top: 0;
		z-index: 100;
		background: var(--warning);
		color: var(--accent-text);
		text-align: center;
		padding: var(--space-2) var(--space-4);
		font-size: var(--text-sm);
		font-weight: 500;
	}
</style>
