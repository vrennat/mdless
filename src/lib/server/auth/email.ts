/**
 * Email validation and normalization.
 * Pure functions — no platform dependencies.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

/**
 * Normalize an email address: lowercase, trim.
 */
export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

/**
 * Validate an email address format.
 * Returns null if valid, or an error message string if invalid.
 */
export function validateEmail(email: string): string | null {
	if (!email || typeof email !== 'string') {
		return 'Email is required';
	}

	const normalized = normalizeEmail(email);

	if (normalized.length === 0) {
		return 'Email is required';
	}

	if (normalized.length > MAX_EMAIL_LENGTH) {
		return 'Email is too long';
	}

	if (!EMAIL_REGEX.test(normalized)) {
		return 'Invalid email format';
	}

	return null;
}
