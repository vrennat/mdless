import { describe, it, expect } from 'vitest';
import { getWebAuthnErrorMessage } from '$lib/auth/webauthn';
import { AuthApiError } from '$lib/auth/api';

// WebAuthnError-like class for testing
class MockWebAuthnError extends Error {
	code: string;
	constructor(code: string, message: string) {
		super(message);
		this.name = 'WebAuthnError';
		this.code = code;
	}
}

// --- getWebAuthnErrorMessage ---

describe('getWebAuthnErrorMessage', () => {
	it('maps ERROR_CEREMONY_ABORTED to friendly message', () => {
		const err = new MockWebAuthnError('ERROR_CEREMONY_ABORTED', 'ceremony aborted');
		expect(getWebAuthnErrorMessage(err)).toBe('Passkey prompt was cancelled.');
	});

	it('maps ERROR_INVALID_DOMAIN', () => {
		const err = new MockWebAuthnError('ERROR_INVALID_DOMAIN', 'invalid domain');
		expect(getWebAuthnErrorMessage(err)).toBe('Passkey is using an invalid domain. Please try again.');
	});

	it('maps ERROR_INVALID_RP_ID', () => {
		const err = new MockWebAuthnError('ERROR_INVALID_RP_ID', 'invalid rp id');
		expect(getWebAuthnErrorMessage(err)).toBe('Passkey relying party ID mismatch. Please try again.');
	});

	it('maps ERROR_AUTHENTICATOR_GENERAL_ERROR', () => {
		const err = new MockWebAuthnError('ERROR_AUTHENTICATOR_GENERAL_ERROR', 'general error');
		expect(getWebAuthnErrorMessage(err)).toBe('An error occurred with your authenticator. Please try again.');
	});

	it('maps ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT', () => {
		const err = new MockWebAuthnError(
			'ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT',
			'no discoverable',
		);
		expect(getWebAuthnErrorMessage(err)).toBe('Your authenticator does not support passkeys.');
	});

	it('maps ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT', () => {
		const err = new MockWebAuthnError(
			'ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT',
			'no user verification',
		);
		expect(getWebAuthnErrorMessage(err)).toBe('Your authenticator does not support user verification.');
	});

	it('maps ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED', () => {
		const err = new MockWebAuthnError('ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED', 'already registered');
		expect(getWebAuthnErrorMessage(err)).toBe('This passkey has already been registered.');
	});

	it('maps ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY to its message', () => {
		const err = new MockWebAuthnError('ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', 'specific cause message');
		expect(getWebAuthnErrorMessage(err)).toBe('specific cause message');
	});

	it('falls back to message for unknown WebAuthnError code', () => {
		const err = new MockWebAuthnError('UNKNOWN_CODE', 'some unknown error');
		expect(getWebAuthnErrorMessage(err)).toBe('some unknown error');
	});

	it('maps DOMException NotAllowedError', () => {
		const err = new DOMException('user cancelled', 'NotAllowedError');
		expect(getWebAuthnErrorMessage(err)).toBe('Passkey prompt was cancelled or not allowed.');
	});

	it('maps DOMException AbortError', () => {
		const err = new DOMException('aborted', 'AbortError');
		expect(getWebAuthnErrorMessage(err)).toBe('Passkey prompt was cancelled.');
	});

	it('maps DOMException SecurityError', () => {
		const err = new DOMException('security', 'SecurityError');
		expect(getWebAuthnErrorMessage(err)).toBe(
			'A security error occurred. Make sure you are using HTTPS or localhost.',
		);
	});

	it('maps DOMException NotSupportedError', () => {
		const err = new DOMException('not supported', 'NotSupportedError');
		expect(getWebAuthnErrorMessage(err)).toBe('Passkeys are not supported on this device.');
	});

	it('maps DOMException unknown name to generic message', () => {
		const err = new Error('Some generic network error');
		expect(getWebAuthnErrorMessage(err)).toBe('Some generic network error');
	});

	it('returns generic for non-Error input', () => {
		expect(getWebAuthnErrorMessage('string error')).toBe('An unexpected error occurred. Please try again.');
		expect(getWebAuthnErrorMessage(null)).toBe('An unexpected error occurred. Please try again.');
		expect(getWebAuthnErrorMessage(undefined)).toBe('An unexpected error occurred. Please try again.');
	});

	it('maps DOMException with unknown name to generic message', () => {
		const err = new DOMException('unknown', 'UnknownError');
		expect(getWebAuthnErrorMessage(err)).toBe('An unexpected error occurred. Please try again.');
	});
});

// --- AuthApiError ---

describe('AuthApiError', () => {
	it('creates an error with status code', () => {
		const err = new AuthApiError('Not found', 404);
		expect(err).toBeInstanceOf(Error);
		expect(err.name).toBe('AuthApiError');
		expect(err.message).toBe('Not found');
		expect(err.status).toBe(404);
	});

	it('is throwable and catchable', () => {
		try {
			throw new AuthApiError('Unauthorized', 401);
		} catch (err) {
			expect(err).toBeInstanceOf(AuthApiError);
			if (err instanceof AuthApiError) {
				expect(err.status).toBe(401);
			}
		}
	});
});
