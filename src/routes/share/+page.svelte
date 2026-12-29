<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';

	let { data, form } = $props();
	// Capture initial content from URL params once (user will edit this)
	let content = $state(untrack(() => data.content) || '');
	let isSubmitting = $state(false);
</script>

<svelte:head>
	<title>Share to mdless</title>
</svelte:head>

<div class="share-container">
	<h1>Share to mdless</h1>

	{#if form?.error}
		<div class="error-message">{form.error}</div>
	{/if}

	<form
		method="POST"
		use:enhance={() => {
			isSubmitting = true;
			return async ({ update }) => {
				await update();
				isSubmitting = false;
			};
		}}
	>
		<div class="form-group">
			<textarea
				name="content"
				class="editor-textarea"
				bind:value={content}
				placeholder="Paste your markdown here..."
				disabled={isSubmitting}
			></textarea>
		</div>

		<div class="form-actions">
			<button type="submit" class="btn btn-primary" disabled={isSubmitting || !content.trim()}>
				{#if isSubmitting}
					Creating...
				{:else}
					Create Link
				{/if}
			</button>
		</div>
	</form>
</div>

<style>
	.share-container {
		max-width: var(--max-w-editor);
		margin: 0 auto;
	}

	h1 {
		margin-bottom: var(--space-4);
	}

	.form-group {
		margin-bottom: var(--space-4);
	}

	.editor-textarea {
		display: block;
		width: 100%;
		min-height: 300px;
		padding: var(--space-4);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		line-height: var(--leading-relaxed);
		color: var(--text-primary);
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		resize: vertical;
	}

	.editor-textarea:focus {
		outline: none;
		border-color: var(--border-focus);
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}

	.error-message {
		background: rgba(251, 73, 52, 0.1);
		border: 1px solid var(--error);
		border-radius: var(--radius-md);
		padding: var(--space-3);
		margin-bottom: var(--space-4);
		color: var(--error);
	}
</style>
