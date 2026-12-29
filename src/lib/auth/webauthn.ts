/**
 * Auth UI helpers — no runtime dependencies besides @simplewebauthn/browser.
 * Pure functions and type-safe wrappers.
 */

import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable } from '@simplewebauthn/browser';

export type WebAuthnAvailability = 'unavailable' | 'checking' | 'available' | 'not-supported';

/**
 * Check whether the current browser supports WebAuthn at all (synchronous).
 */
export function checkWebAuthnSupported(): boolean {
	try {
		return browserSupportsWebAuthn();
	} catch {
		return false;
	}
}

/**
 * Check whether a platform authenticator (TouchID, Windows Hello, etc.) is available (async).
 * Returns false if WebAuthn is not supported in the first place.
 */
export async function checkPlatformAuthenticatorAvailable(): Promise<boolean> {
	if (!checkWebAuthnSupported()) return false;
	try {
		return await platformAuthenticatorIsAvailable();
	} catch {
		return false;
	}
}

/**
 * Map a WebAuthn error to a user-friendly message.
 * Handles WebAuthnError codes, raw DOMException names, and unknown errors.
 */
/**
 * Map a WebAuthn error to a user-friendly message.
 * Handles WebAuthnError codes, raw DOMException names, and unknown errors.
 */
export function getWebAuthnErrorMessage(error: unknown): string {
	if (isWebAuthnError(error)) {
		switch (error.code) {
			case 'ERROR_CEREMONY_ABORTED':
				return 'Passkey prompt was cancelled.';
			case 'ERROR_INVALID_DOMAIN':
				return 'Passkey is using an invalid domain. Please try again.';
			case 'ERROR_INVALID_RP_ID':
				return 'Passkey relying party ID mismatch. Please try again.';
			case 'ERROR_AUTHENTICATOR_GENERAL_ERROR':
				return 'An error occurred with your authenticator. Please try again.';
			case 'ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT':
				return 'Your authenticator does not support passkeys.';
			case 'ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT':
				return 'Your authenticator does not support user verification.';
			case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
				return 'This passkey has already been registered.';
			case 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY':
				return error.message || 'An unknown passkey error occurred.';
			default:
				return error.message || 'An unknown passkey error occurred.';
		}
	}

	// Raw DOMException
	if (error instanceof DOMException) {
		if (error.name === 'NotAllowedError') {
			return 'Passkey prompt was cancelled or not allowed.';
		}
		if (error.name === 'AbortError') {
			return 'Passkey prompt was cancelled.';
		}
		if (error.name === 'SecurityError') {
			return 'A security error occurred. Make sure you are using HTTPS or localhost.';
		}
		if (error.name === 'NotSupportedError') {
			return 'Passkeys are not supported on this device.';
		}
		return 'An unexpected error occurred. Please try again.';
	}

	// Generic Error
	if (error instanceof Error) {
		return error.message;
	}

	return 'An unexpected error occurred. Please try again.';
}

/**
 * Duck-type check: an error is a WebAuthnError if it has a `code` property
 * matching the known WebAuthnErrorCode pattern. Works across module boundaries
 * and with test mocks.
 */
function isWebAuthnError(error: unknown): error is { code: string; message: string } {
	if (!error || typeof error !== 'object') return false;
	const maybe = error as { code?: unknown; name?: unknown };
	if (typeof maybe.code !== 'string') return false;
	return maybe.code.startsWith('ERROR_');
}
