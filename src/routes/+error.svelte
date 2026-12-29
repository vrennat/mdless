<script lang="ts">
	import { page } from '$app/stores';
</script>

<svelte:head>
	<title>Error {$page.status} - mdless</title>
</svelte:head>

<div class="error-container">
	<div class="error-content">
		<h1 class="error-code">{$page.status}</h1>
		<p class="error-message">
			{#if $page.status === 404}
				This paste doesn't exist or has been deleted.
			{:else if $page.status === 403}
				You don't have permission to view this paste.
			{:else if $page.status === 500}
				Something went wrong on our end.
			{:else}
				{$page.error?.message || 'An error occurred'}
			{/if}
		</p>
		<div class="error-actions">
			<a href="/" class="btn btn-primary">Create a New Link</a>
		</div>
	</div>
</div>

<style>
	.error-container {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 60vh;
		text-align: center;
	}

	.error-content {
		max-width: 400px;
	}

	.error-code {
		font-size: 6rem;
		font-weight: 700;
		font-family: var(--font-mono);
		color: var(--text-tertiary);
		margin-bottom: var(--space-4);
		line-height: 1;
	}

	.error-message {
		font-size: var(--text-lg);
		color: var(--text-secondary);
		margin-bottom: var(--space-6);
	}

	.error-actions {
		display: flex;
		justify-content: center;
		gap: var(--space-3);
	}
</style>
