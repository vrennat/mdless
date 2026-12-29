import { describe, it, expect, beforeAll } from 'vitest';
import {
	randomBase64URL,
	sha256Hex,
	base64URLDecode,
	base64URLEncode,
	serializeSessionCookie,
	clearSessionCookie,
	parseSessionToken,
	getRPID,
	isExpectedOrigin,
	resolveAppOrigin
} from '$lib/server/auth/tokens';
import { validateEmail, normalizeEmail } from '$lib/server/auth/email';

// Ensure crypto.subtle is available in jsdom
beforeAll(() => {
	if (typeof crypto !== 'undefined' && !crypto.subtle) {
		// jsdom doesn't provide subtle crypto, skip tests that need it
	}
});

// --- tokens.ts helpers ---

describe('auth tokens', () => {
	it('randomBase64URL produces correct length', () => {
		const token = randomBase64URL(32);
		expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
		// 32 bytes -> 43 base64url chars (no padding)
		expect(token.length).toBe(43);
	});

	it('randomBase64URL default produces 32 bytes', () => {
		const token = randomBase64URL();
		expect(token.length).toBe(43);
	});

	it('sha256Hex produces hex string', async () => {
		const hash = await sha256Hex('hello');
		expect(hash).toMatch(/^[0-9a-f]{64}$/);
	});

	it('sha256Hex is deterministic', async () => {
		const hash1 = await sha256Hex('test');
		const hash2 = await sha256Hex('test');
		expect(hash1).toBe(hash2);
	});

	it('sha256Hex produces different output for different inputs', async () => {
		const hash1 = await sha256Hex('hello');
		const hash2 = await sha256Hex('world');
		expect(hash1).not.toBe(hash2);
	});

	it('base64URLEncode/base64URLDecode roundtrip', () => {
		const original = new Uint8Array([0, 1, 2, 3, 255, 254, 253, 252]);
		const encoded = base64URLEncode(original);
		const decoded = base64URLDecode(encoded);
		expect(Array.from(decoded)).toEqual(Array.from(original));
	});

	it('base64URLEncode produces URL-safe string', () => {
		// Bytes that would produce + and / in regular base64
		const buf = new Uint8Array([62, 63, 64, 251, 252, 253]);
		const encoded = base64URLEncode(buf);
		expect(encoded).not.toContain('+');
		expect(encoded).not.toContain('/');
		expect(encoded).not.toContain('=');
	});

	it('base64URLDecode handles padded input', () => {
		// 1 byte -> needs padding
		const buf = new Uint8Array([42]);
		const encoded = base64URLEncode(buf);
		const decoded = base64URLDecode(encoded);
		expect(Array.from(decoded)).toEqual([42]);
	});

	it('serializeSessionCookie includes all required attributes', () => {
		const token = 'test-token-value';
		const expiresAt = new Date('2030-01-01T00:00:00Z');
		const cookie = serializeSessionCookie(token, expiresAt);

		expect(cookie).toContain('__Host-mdless-session=test-token-value');
		expect(cookie).toContain('HttpOnly');
		expect(cookie).toContain('Secure');
		expect(cookie).toContain('SameSite=Lax');
		expect(cookie).toContain('Path=/');
		expect(cookie).toContain('Expires=');
		expect(cookie).toContain('Max-Age=');
	});

	it('clearSessionCookie expires the cookie', () => {
		const cookie = clearSessionCookie();
		expect(cookie).toContain('__Host-mdless-session=');
		expect(cookie).toContain('Max-Age=0');
		expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
	});

	it('parseSessionToken extracts token from cookie header', () => {
		const cookie = '__Host-mdless-session=abc123; other=value';
		expect(parseSessionToken(cookie)).toBe('abc123');
	});

	it('parseSessionToken returns null for missing cookie', () => {
		expect(parseSessionToken(null)).toBeNull();
		expect(parseSessionToken('')).toBeNull();
		expect(parseSessionToken('other=value')).toBeNull();
	});

	it('parseSessionToken handles empty token value', () => {
		expect(parseSessionToken('__Host-mdless-session=')).toBeNull();
	});

	it('getRPID extracts hostname from URL', () => {
		expect(getRPID('https://mdless.net')).toBe('mdless.net');
		expect(getRPID('https://app.mdless.net')).toBe('app.mdless.net');
		expect(getRPID('http://localhost:5173')).toBe('localhost');
	});

	it('getRPID defaults to localhost for invalid URL', () => {
		expect(getRPID('')).toBe('localhost');
	});

	it('uses request origin for local auth and configured origin in production', () => {
		expect(resolveAppOrigin('https://mdless.net', 'http://localhost:8787')).toBe('http://localhost:8787');
		expect(resolveAppOrigin('https://mdless.net', 'https://mdless.workers.dev')).toBe('https://mdless.net');
	});

	it('isExpectedOrigin matches origins correctly', () => {
		expect(isExpectedOrigin('https://mdless.net', 'https://mdless.net')).toBe(true);
		expect(isExpectedOrigin('https://mdless.net/some/path', 'https://mdless.net')).toBe(true);
		expect(isExpectedOrigin('https://evil.com', 'https://mdless.net')).toBe(false);
		expect(isExpectedOrigin('', 'https://mdless.net')).toBe(false);
	});
});

// --- email.ts helpers ---

describe('auth email', () => {
	it('normalizeEmail lowercases and trims', () => {
		expect(normalizeEmail('  User@Example.COM  ')).toBe('user@example.com');
	});

	it('validateEmail accepts valid emails', () => {
		expect(validateEmail('user@example.com')).toBeNull();
		expect(validateEmail('test@sub.example.co')).toBeNull();
	});

	it('validateEmail rejects invalid emails', () => {
		expect(validateEmail('')).not.toBeNull();
		expect(validateEmail('not-an-email')).not.toBeNull();
		expect(validateEmail('@domain.com')).not.toBeNull();
		expect(validateEmail('user@')).not.toBeNull();
	});

	it('validateEmail rejects null/undefined', () => {
		expect(validateEmail(null as unknown as string)).not.toBeNull();
		expect(validateEmail(undefined as unknown as string)).not.toBeNull();
	});
});
