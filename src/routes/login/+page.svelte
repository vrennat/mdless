<script lang="ts">
	import MagicLinkForm from '$lib/components/auth/MagicLinkForm.svelte';
	import PasskeySignInButton from '$lib/components/auth/PasskeySignInButton.svelte';
</script>

<svelte:head>
	<title>Sign in — mdless</title>
	<meta name="description" content="Sign in to mdless with a magic link or passkey." />
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<div class="login-page">
	<div class="login-card">
		<h1 class="login-title">Sign in</h1>
		<p class="login-subtitle">Sign in to save your pastes and access your workspace.</p>

		<div class="magic-link-section">
			<h2 class="section-title">Email</h2>
			<MagicLinkForm />
		</div>

		<div class="divider">
			<span class="divider-text">or</span>
		</div>

		<div class="passkey-section">
			<h2 class="section-title">Passkey</h2>
			<PasskeySignInButton />
		</div>
	</div>
</div>

<style>
	.login-page {
		display: flex;
		justify-content: center;
		align-items: flex-start;
		padding-top: var(--space-12);
		min-height: calc(100vh - 60px);
	}

	.login-card {
		width: 100%;
		max-width: 400px;
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: var(--space-8);
	}

	.login-title {
		font-size: var(--text-xl);
		font-weight: 700;
		margin-bottom: var(--space-2);
		text-align: center;
	}

	.login-subtitle {
		font-size: var(--text-sm);
		color: var(--text-secondary);
		text-align: center;
		margin-bottom: var(--space-8);
	}

	.section-title {
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--text-secondary);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin-bottom: var(--space-3);
	}

	.magic-link-section {
		margin-bottom: var(--space-6);
	}

	.divider {
		display: flex;
		align-items: center;
		margin: var(--space-6) 0;
	}

	.divider::before,
	.divider::after {
		content: '';
		flex: 1;
		border-top: 1px solid var(--border);
	}

	.divider-text {
		padding: 0 var(--space-3);
		font-size: var(--text-xs);
		color: var(--text-tertiary);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
</style>
