/**
 * Cryptographic token helpers for auth.
 * Pure functions — no platform dependencies.
 */

const SESSION_COOKIE_NAME = '__Host-mdless-session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

/**
 * Generate cryptographically random bytes encoded as base64url (no padding).
 */
export function randomBase64URL(bytes = 32): string {
	const buf = new Uint8Array(bytes);
	crypto.getRandomValues(buf);
	return base64URLEncode(buf);
}

/**
 * Compute SHA-256 hash of input string, returned as hex.
 */
export async function sha256Hex(input: string): Promise<string> {
	const data = new TextEncoder().encode(input);
	const hash = await crypto.subtle.digest('SHA-256', data);
	const bytes = new Uint8Array(hash);
	return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Base64url-encode a Uint8Array (no padding).
 */
export function base64URLEncode(buf: Uint8Array): string {
	const base64 = btoa(String.fromCharCode(...buf));
	return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Base64url-decode a string to Uint8Array.
 */
export function base64URLDecode(str: string): Uint8Array {
	const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
	const padding = base64.length % 4 === 3 ? '=' : base64.length % 4 === 2 ? '==' : '';
	return Uint8Array.from(atob(base64 + padding), (c) => c.charCodeAt(0));
}

/**
 * Serialize a Set-Cookie header value for the session cookie.
 */
export function serializeSessionCookie(token: string, expiresAt: Date): string {
	return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=${expiresAt.toUTCString()}; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
}

/**
 * Serialize a Set-Cookie header value to clear the session cookie.
 */
export function clearSessionCookie(): string {
	return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0`;
}

/**
 * Parse the raw session token from a cookie string.
 * Returns null if cookie is missing or empty.
 */
export function parseSessionToken(cookieHeader: string | null): string | null {
	if (!cookieHeader) return null;
	for (const part of cookieHeader.split(';')) {
		const trimmed = part.trim();
		if (trimmed.startsWith(`${SESSION_COOKIE_NAME}=`)) {
			return trimmed.slice(SESSION_COOKIE_NAME.length + 1) || null;
		}
	}
	return null;
}

/**
 * Use the request origin for local development, otherwise prefer the configured canonical origin.
 */
export function resolveAppOrigin(configuredOrigin: string | undefined, requestOrigin: string): string {
	try {
		const requestUrl = new URL(requestOrigin);
		if (requestUrl.hostname === 'localhost' || requestUrl.hostname === '127.0.0.1') {
			return requestUrl.origin;
		}
	} catch {
		return configuredOrigin ?? requestOrigin;
	}
	return configuredOrigin ?? requestOrigin;
}

/**
 * Extract the base domain from APP_ORIGIN for RP ID.
 * e.g. "https://mdless.net" -> "mdless.net"
 */
export function getRPID(origin: string): string {
	try {
		const url = new URL(origin);
		return url.hostname;
	} catch {
		return 'localhost';
	}
}

/**
 * Validate that an origin string matches an expected origin.
 */
export function isExpectedOrigin(origin: string, expectedOrigin: string): boolean {
	if (!origin || !expectedOrigin) return false;
	try {
		const o = new URL(origin);
		const e = new URL(expectedOrigin);
		return o.origin === e.origin;
	} catch {
		return false;
	}
}
