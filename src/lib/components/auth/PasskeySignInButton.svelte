<script lang="ts">
	import { startAuthentication } from '@simplewebauthn/browser';
	import { postPasskeyAuthOptions, postPasskeyAuthVerify } from '$lib/auth/api';
	import { checkWebAuthnSupported, getWebAuthnErrorMessage } from '$lib/auth/webauthn';
	import { goto } from '$app/navigation';

	let {
		class: className = '',
	}: {
		class?: string;
	} = $props();

	let status = $state<'idle' | 'loading' | 'error'>('idle');
	let errorMessage = $state('');
	let webauthnSupported = $state(false);

	$effect(() => {
		if (typeof window !== 'undefined') {
			webauthnSupported = checkWebAuthnSupported();
		}
	});

	async function handleSignIn() {
		if (status === 'loading') return;

		status = 'loading';
		errorMessage = '';

		try {
			const optionsJSON = await postPasskeyAuthOptions();
			const authResponse = await startAuthentication({ optionsJSON });

			const verifyResult = await postPasskeyAuthVerify(authResponse);

			if (verifyResult.verified) {
				goto('/workspace');
			} else {
				status = 'error';
				errorMessage = 'Passkey verification failed. Please try again.';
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
</script>

{#if webauthnSupported}
	<div class="passkey-auth">
		{#if status === 'error'}
			<div class="passkey-error" role="alert">
				<span class="error-text">{errorMessage}</span>
				<button class="error-dismiss" onclick={dismissError} aria-label="Dismiss error">&times;</button>
			</div>
		{/if}
		<button
			class="btn btn-secondary btn-full {className}"
			onclick={handleSignIn}
			disabled={status === 'loading'}
			aria-label={status === 'loading' ? 'Signing in with passkey...' : 'Sign in with passkey'}
		>
			{#if status === 'loading'}
				Signing in...
			{:else}
				<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
					<polyline points="10 17 15 12 10 7" />
					<line x1="15" y1="12" x2="3" y2="12" />
				</svg>
				Sign in with passkey
			{/if}
		</button>
	</div>
{/if}

<style>
	.passkey-auth {
		width: 100%;
	}

	.passkey-error {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		background: color-mix(in srgb, var(--error) 10%, transparent);
		border: 1px solid var(--error);
		border-radius: var(--radius-md);
		margin-bottom: var(--space-2);
		font-size: var(--text-xs);
	}

	.error-text {
		flex: 1;
		color: var(--error);
	}

	.error-dismiss {
		flex-shrink: 0;
		background: none;
		border: none;
		color: var(--error);
		cursor: pointer;
		padding: var(--space-1);
		font-size: 1rem;
		line-height: 1;
		border-radius: var(--radius-sm);
	}

	.error-dismiss:hover {
		background: color-mix(in srgb, var(--error) 20%, transparent);
	}

	:global(.btn-full) {
		width: 100%;
	}
</style>
