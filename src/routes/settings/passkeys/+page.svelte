<script lang="ts">
	import PasskeyRegisterButton from '$lib/components/auth/PasskeyRegisterButton.svelte';
</script>

<svelte:head>
	<title>Passkeys — mdless</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<div class="passkeys-page">
	<div class="passkeys-card">
		<h1 class="page-title">Passkeys</h1>
		<p class="page-subtitle">
			Register a passkey to sign in quickly and securely using your device's built-in
			authenticator (Touch ID, Windows Hello, etc.).
		</p>

		<div class="register-section">
			<PasskeyRegisterButton />
		</div>
	</div>
</div>

<style>
	.passkeys-page {
		display: flex;
		justify-content: center;
		align-items: flex-start;
		padding-top: var(--space-8);
		min-height: calc(100vh - 60px);
	}

	.passkeys-card {
		width: 100%;
		max-width: 500px;
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: var(--space-8);
	}

	.page-title {
		font-size: var(--text-xl);
		font-weight: 700;
		margin-bottom: var(--space-2);
	}

	.page-subtitle {
		font-size: var(--text-sm);
		color: var(--text-secondary);
		margin-bottom: var(--space-6);
		line-height: var(--leading-relaxed);
	}

	.register-section {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}
</style>
