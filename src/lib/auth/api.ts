/**
 * Auth API helpers — typed fetch wrappers for auth endpoints.
 * Same-origin requests always include Content-Type application/json.
 */

import type {
	PublicKeyCredentialRequestOptionsJSON,
	PublicKeyCredentialCreationOptionsJSON,
	AuthenticationResponseJSON,
	RegistrationResponseJSON,
} from '@simplewebauthn/browser';

interface MagicLinkResponse {
	success: true;
	message: string;
}

interface PasskeyAuthVerifyResponse {
	verified: true;
	email: string;
}

interface PasskeyRegisterVerifyResponse {
	verified: true;
}

export class AuthApiError extends Error {
	constructor(
		message: string,
		public readonly status: number,
	) {
		super(message);
		this.name = 'AuthApiError';
	}
}

async function request<T>(url: string, body: unknown): Promise<T> {
	const response = await fetch(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});

	if (!response.ok) {
		let message = 'Request failed';
		try {
			const data = (await response.json()) as { message?: string; error?: string };
			message = data.message ?? data.error ?? message;
		} catch {
			// use default message
		}
		throw new AuthApiError(message, response.status);
	}

	return response.json() as Promise<T>;
}

/**
 * Send a magic link email.
 * Returns generic success regardless of whether the email is valid (no enumeration).
 */
export async function postMagicLink(email: string): Promise<MagicLinkResponse> {
	return request<MagicLinkResponse>('/api/auth/magic-link', { email });
}

/**
 * Request passkey authentication options from the server.
 */
export async function postPasskeyAuthOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
	return request<PublicKeyCredentialRequestOptionsJSON>('/api/auth/passkey/auth/options', {});
}

/**
 * Verify a passkey authentication response.
 */
export async function postPasskeyAuthVerify(
	response: AuthenticationResponseJSON,
): Promise<PasskeyAuthVerifyResponse> {
	return request<PasskeyAuthVerifyResponse>('/api/auth/passkey/auth/verify', response);
}

/**
 * Request passkey registration options from the server.
 * Requires an active session (account must be in locals).
 */
export async function postPasskeyRegisterOptions(): Promise<PublicKeyCredentialCreationOptionsJSON> {
	return request<PublicKeyCredentialCreationOptionsJSON>('/api/auth/passkey/register/options', {});
}

/**
 * Verify a passkey registration response.
 * Requires an active session.
 */
export async function postPasskeyRegisterVerify(
	response: RegistrationResponseJSON,
): Promise<PasskeyRegisterVerifyResponse> {
	return request<PasskeyRegisterVerifyResponse>('/api/auth/passkey/register/verify', response);
}
