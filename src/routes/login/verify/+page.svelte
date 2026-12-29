<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';

	let isVerifying = $state(false);
	let errorMessage = $state<string | null>(null);
	let token = $derived($page.url.searchParams.get('token'));

	async function handleContinue(): Promise<void> {
		if (!token || isVerifying) return;
		isVerifying = true;
		errorMessage = null;

		try {
			const response = await fetch('/api/auth/magic-link/verify', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ token }),
			});
			if (!response.ok) {
				const body = (await response.json()) as { message?: string };
				throw new Error(body.message ?? 'This sign-in link is invalid or expired.');
			}
			await invalidateAll();
			await goto('/workspace');
		} catch (cause) {
			errorMessage = cause instanceof Error ? cause.message : 'Sign in failed. Please request another link.';
		} finally {
			isVerifying = false;
		}
	}
</script>

<svelte:head>
	<title>Confirm sign in -- mdless</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="verify-card" aria-labelledby="verify-title">
	<h1 id="verify-title">Confirm sign in</h1>
	{#if token}
		<p>Continue to use this one-time link and open your workspace.</p>
		<button class="btn btn-primary" onclick={handleContinue} disabled={isVerifying}>
			{isVerifying ? 'Signing in...' : 'Continue to mdless'}
		</button>
	{:else}
		<p role="alert">This sign-in link is incomplete.</p>
		<a class="btn btn-secondary" href="/login">Request another link</a>
	{/if}
	{#if errorMessage}
		<p class="error" role="alert">{errorMessage}</p>
		<a href="/login">Request another link</a>
	{/if}
</section>

<style>
	.verify-card {
		max-width: 30rem;
		margin: var(--space-12) auto;
		padding: var(--space-6);
		display: grid;
		gap: var(--space-4);
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	.error { color: var(--error); }
</style>
