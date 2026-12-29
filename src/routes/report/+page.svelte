<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';

	let { data, form } = $props();

	let slug = $state(untrack(() => data.slug || ''));
	let reason = $state(untrack(() => form?.reason || ''));
	let details = $state(untrack(() => form?.details || ''));
	let submitting = $state(false);
</script>

<svelte:head>
	<title>Report Abuse - mdless</title>
</svelte:head>

<div class="report-container">
	<h1>Report Abuse</h1>

	{#if form?.success}
		<div class="success-message">
			<p>Thank you for your report. We'll review it shortly.</p>
			<a href="/" class="btn">Back to home</a>
		</div>
	{:else}
		<p class="description">If you believe a paste violates our terms of use, please report it below.</p>

		{#if form?.error}
			<div class="error-message">{form.error}</div>
		{/if}

		<form method="POST" use:enhance={() => {
			submitting = true;
			return async ({ update }) => {
				submitting = false;
				await update();
			};
		}}>
			<div class="field">
				<label for="slug">Paste URL or slug</label>
				<input
					type="text"
					id="slug"
					name="slug"
					bind:value={slug}
					placeholder="e.g. abc123 or https://mdless.net/abc123"
					required
				/>
			</div>

			<div class="field">
				<label for="reason">Reason</label>
				<select id="reason" name="reason" bind:value={reason} required>
					<option value="">Select a reason...</option>
					<option value="spam">Spam</option>
					<option value="malware">Malware / Phishing</option>
					<option value="illegal">Illegal content</option>
					<option value="harassment">Harassment</option>
					<option value="other">Other</option>
				</select>
			</div>

			<div class="field">
				<label for="details">Additional details (optional)</label>
				<textarea
					id="details"
					name="details"
					bind:value={details}
					placeholder="Please provide any additional context..."
					rows="4"
				></textarea>
			</div>

			<button type="submit" class="btn btn-primary" disabled={submitting}>
				{submitting ? 'Submitting...' : 'Submit Report'}
			</button>
		</form>
	{/if}
</div>

<style>
	.report-container {
		max-width: 600px;
		margin: 0 auto;
		padding: var(--space-6) var(--space-4);
	}

	h1 {
		margin-bottom: var(--space-2);
	}

	.description {
		color: var(--text-muted);
		margin-bottom: var(--space-6);
	}

	.field {
		margin-bottom: var(--space-4);
	}

	label {
		display: block;
		margin-bottom: var(--space-1);
		font-weight: 500;
		color: var(--text-primary);
	}

	input, select, textarea {
		width: 100%;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-secondary);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.95rem;
	}

	input:focus, select:focus, textarea:focus {
		outline: none;
		border-color: var(--accent);
	}

	textarea {
		resize: vertical;
	}

	.error-message {
		padding: var(--space-3);
		margin-bottom: var(--space-4);
		border-radius: var(--radius);
		background: rgba(204, 36, 29, 0.15);
		color: #fb4934;
		border: 1px solid rgba(204, 36, 29, 0.3);
	}

	.success-message {
		text-align: center;
		padding: var(--space-6);
	}

	.success-message p {
		margin-bottom: var(--space-4);
		color: var(--text-primary);
	}

	.btn {
		display: inline-block;
		padding: var(--space-2) var(--space-4);
		border-radius: var(--radius);
		text-decoration: none;
		font-weight: 500;
		cursor: pointer;
		border: 1px solid var(--border);
		background: var(--bg-secondary);
		color: var(--text-primary);
	}

	.btn-primary {
		background: var(--accent);
		color: var(--bg-primary);
		border-color: var(--accent);
	}

	.btn-primary:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>
