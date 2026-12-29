<script lang="ts">
	import { startRegistration } from '@simplewebauthn/browser';
	import { postPasskeyRegisterOptions, postPasskeyRegisterVerify } from '$lib/auth/api';
	import { checkWebAuthnSupported, getWebAuthnErrorMessage } from '$lib/auth/webauthn';

	let {
		class: className = '',
	}: {
		class?: string;
	} = $props();

	let status = $state<'idle' | 'loading' | 'success' | 'error'>('idle');
	let errorMessage = $state('');
	let successMessage = $state('');
	let webauthnSupported = $state(false);

	$effect(() => {
		if (typeof window !== 'undefined') {
			webauthnSupported = checkWebAuthnSupported();
		}
	});

	async function handleRegister() {
		if (status === 'loading') return;

		status = 'loading';
		errorMessage = '';
		successMessage = '';

		try {
			const optionsJSON = await postPasskeyRegisterOptions();
			const regResponse = await startRegistration({ optionsJSON });

			const verifyResult = await postPasskeyRegisterVerify(regResponse);

			if (verifyResult.verified) {
				status = 'success';
				successMessage = 'Passkey registered successfully.';
			} else {
				status = 'error';
				errorMessage = 'Passkey registration failed. Please try again.';
			}
		} catch (err) {
			status = 'error';
			errorMessage = getWebAuthnErrorMessage(err);
		}
	}

	function dismissError() {
		errorMessage = '';
		status = 'idle';
	}

	function dismissSuccess() {
		successMessage = '';
		status = 'idle';
	}
</script>

<div class="passkey-register">
	{#if status === 'success'}
		<div class="passkey-success" role="status" aria-live="polite">
			<span>{successMessage}</span>
			<button class="success-dismiss" onclick={dismissSuccess} aria-label="Dismiss">&times;</button>
		</div>
	{/if}
	{#if status === 'error'}
		<div class="passkey-error" role="alert">
			<span class="error-text">{errorMessage}</span>
			<button class="error-dismiss" onclick={dismissError} aria-label="Dismiss error">&times;</button>
		</div>
	{/if}
	<button
		class="btn btn-secondary {className}"
		onclick={handleRegister}
		disabled={status === 'loading' || !webauthnSupported}
		aria-label={status === 'loading' ? 'Registering passkey...' : 'Add passkey'}
	>
		{#if status === 'loading'}
			Registering...
		{:else}
			Add passkey
		{/if}
	</button>
	{#if !webauthnSupported}
		<p class="unsupported-hint">Passkeys are not supported in this browser.</p>
	{/if}
</div>

<style>
	.passkey-register {
		width: 100%;
	}

	.passkey-error,
	.passkey-success {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		margin-bottom: var(--space-2);
		font-size: var(--text-xs);
	}

	.passkey-error {
		background: color-mix(in srgb, var(--error) 10%, transparent);
		border: 1px solid var(--error);
	}

	.passkey-success {
		background: color-mix(in srgb, var(--success) 10%, transparent);
		border: 1px solid var(--success);
		color: var(--success);
	}

	.error-text {
		flex: 1;
		color: var(--error);
	}

	.error-dismiss,
	.success-dismiss {
		flex-shrink: 0;
		background: none;
		border: none;
		color: inherit;
		cursor: pointer;
		padding: var(--space-1);
		font-size: 1rem;
		line-height: 1;
		border-radius: var(--radius-sm);
	}

	.error-dismiss:hover {
		background: color-mix(in srgb, var(--error) 20%, transparent);
	}

	.success-dismiss:hover {
		background: color-mix(in srgb, var(--success) 20%, transparent);
	}

	.unsupported-hint {
		margin-top: var(--space-1);
		font-size: var(--text-xs);
		color: var(--text-tertiary);
	}
</style>
