<script lang="ts">
	import { postMagicLink } from '$lib/auth/api';

	let email = $state('');
	let status = $state<'idle' | 'submitting' | 'success' | 'error'>('idle');
	let errorMessage = $state('');
	let isOnline = $state(typeof navigator !== 'undefined' ? navigator.onLine : true);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const handleOnline = () => (isOnline = true);
		const handleOffline = () => (isOnline = false);
		window.addEventListener('online', handleOnline);
		window.addEventListener('offline', handleOffline);
		return () => {
			window.removeEventListener('online', handleOnline);
			window.removeEventListener('offline', handleOffline);
		};
	});

	async function handleSubmit(event: Event) {
		event.preventDefault();
		if (!email.trim() || status === 'submitting') return;

		if (!isOnline) {
			status = 'error';
			errorMessage = 'You appear to be offline. Please check your connection and try again.';
			return;
		}

		status = 'submitting';
		errorMessage = '';

		try {
			await postMagicLink(email.trim());
			status = 'success';
		} catch (err) {
			status = 'error';
			errorMessage = err instanceof Error ? err.message : 'Failed to send magic link. Please try again.';
		}
	}
</script>

{#if status === 'success'}
	<div class="success-message" role="status" aria-live="polite">
		Check your email for a sign-in link. If it doesn't arrive, check your spam folder.
	</div>
{:else}
	<form onsubmit={handleSubmit} novalidate>
		<div class="form-group">
			<label for="email" class="label">
				{#if status === 'submitting'}
					<span class="sr-only">Sending magic link...</span>
				{/if}
				Email address
			</label>
			<input
				id="email"
				type="email"
				bind:value={email}
				autocomplete="email"
				placeholder="you@example.com"
				class="input"
				class:input-error={status === 'error'}
				disabled={status === 'submitting'}
				required
				aria-describedby={status === 'error' ? 'magic-link-error' : undefined}
			/>
			{#if status === 'error'}
				<p id="magic-link-error" class="error-text" role="alert">{errorMessage}</p>
			{/if}
		</div>
		<button
			type="submit"
			class="btn btn-primary btn-full"
			disabled={status === 'submitting' || !email.trim() || !isOnline}
		>
			{#if status === 'submitting'}
				Sending...
			{:else}
				Send magic link
			{/if}
		</button>
	</form>
{/if}

{#if !isOnline && status === 'idle'}
	<p class="offline-hint" role="status">You are offline. Reconnect to sign in.</p>
{/if}

<style>
	.form-group {
		margin-bottom: var(--space-3);
	}

	.label {
		display: block;
		font-size: var(--text-sm);
		font-weight: 500;
		margin-bottom: var(--space-1);
	}

	.input-error {
		border-color: var(--error) !important;
	}

	.error-text {
		margin-top: var(--space-1);
		font-size: var(--text-xs);
		color: var(--error);
	}

	.offline-hint {
		margin-top: var(--space-2);
		font-size: var(--text-xs);
		color: var(--warning);
		text-align: center;
	}

	.success-message {
		padding: var(--space-4);
		background: color-mix(in srgb, var(--success) 10%, transparent);
		border: 1px solid var(--success);
		border-radius: var(--radius-md);
		color: var(--success);
		font-size: var(--text-sm);
		text-align: center;
	}

	:global(.btn-full) {
		width: 100%;
	}
</style>
