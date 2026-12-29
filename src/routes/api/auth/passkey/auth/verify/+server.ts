import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { getRPID, randomBase64URL, sha256Hex, serializeSessionCookie, base64URLDecode, isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';

export const POST: RequestHandler = async ({ request, platform, url }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	// Same-origin check
	const origin = request.headers.get('Origin');
	const expectedOrigin = resolveAppOrigin(platform.env.APP_ORIGIN, url.origin);
	if (!origin || !isExpectedOrigin(origin, expectedOrigin)) {
		throw error(403, 'Cross-origin request rejected');
	}

	const { DB } = platform.env;
	const appOrigin = expectedOrigin;
	const rpID = getRPID(appOrigin);

	// Read challenge cookie
	const cookieHeader = request.headers.get('cookie') || '';
	let challengeId: string | null = null;
	for (const part of cookieHeader.split(';')) {
		const trimmed = part.trim();
		if (trimmed.startsWith('__Host-mdless-auth-challenge=')) {
			challengeId = trimmed.slice('__Host-mdless-auth-challenge='.length);
			break;
		}
	}

	if (!challengeId) {
		throw error(400, 'No challenge found. Please try again.');
	}

	const now = Math.floor(Date.now() / 1000);

	// Look up challenge (must be authentication type, not expired)
	const challengeRow = await DB
		.prepare('SELECT id, challenge, type, expires_at FROM auth_challenges WHERE id = ? AND type = ? AND expires_at > ?')
		.bind(challengeId, 'authentication', now)
		.first<{ id: string; challenge: string; type: string; expires_at: number }>();

	if (!challengeRow) {
		throw error(400, 'Invalid or expired challenge. Please try again.');
	}

	// Parse response body
	let response: AuthenticationResponseJSON;
	try {
		response = await request.json();
	} catch {
		throw error(400, 'Invalid request body');
	}

	// Find credential by response id
	const credentialRow = await DB
		.prepare('SELECT id, account_id, public_key, counter FROM passkey_credentials WHERE id = ?')
		.bind(response.id)
		.first<{ id: string; account_id: string; public_key: string; counter: number }>();

	if (!credentialRow) {
		throw error(400, 'Credential not found');
	}

	// Build WebAuthnCredential for verification
	const credential = {
		id: credentialRow.id,
		publicKey: base64URLDecode(credentialRow.public_key).slice(),
		counter: credentialRow.counter
	};

	// Verify authentication response
	let verification;
	try {
		verification = await verifyAuthenticationResponse({
			response,
			expectedChallenge: challengeRow.challenge,
			expectedOrigin: appOrigin,
			expectedRPID: rpID,
			credential
		});
	} catch {
		throw error(400, 'Authentication verification failed');
	}

	if (!verification.verified) {
		throw error(400, 'Authentication verification failed');
	}

	// Atomically consume the challenge before creating session
	const deleteResult = await DB
		.prepare('DELETE FROM auth_challenges WHERE id = ?')
		.bind(challengeId)
		.run();

	if (!deleteResult.meta.changes || deleteResult.meta.changes === 0) {
		throw error(400, 'Challenge already consumed');
	}

	// Update credential counter
	await DB
		.prepare('UPDATE passkey_credentials SET counter = ?, last_used_at = ? WHERE id = ?')
		.bind(verification.authenticationInfo.newCounter, now, credentialRow.id)
		.run();

	// Look up account
	const accountRow = await DB
		.prepare('SELECT id, email, created_at, last_login_at FROM accounts WHERE id = ?')
		.bind(credentialRow.account_id)
		.first<{ id: string; email: string; created_at: number; last_login_at: number }>();

	if (!accountRow) {
		throw error(400, 'Account not found');
	}

	// Update last login
	await DB
		.prepare('UPDATE accounts SET last_login_at = ? WHERE id = ?')
		.bind(now, accountRow.id)
		.run();

	// Create session
	const rawSessionToken = randomBase64URL(32);
	const sessionTokenHash = await sha256Hex(rawSessionToken);
	const sessionId = crypto.randomUUID();
	const sessionExpiresAt = now + 30 * 24 * 60 * 60; // 30 days

	await DB
		.prepare('INSERT INTO sessions (id, account_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
		.bind(sessionId, accountRow.id, sessionTokenHash, now, sessionExpiresAt)
		.run();

	// Set session cookie and clear challenge cookie
	const expiresDate = new Date(sessionExpiresAt * 1000);
	const setCookieSession = serializeSessionCookie(rawSessionToken, expiresDate);
	const clearChallenge = `__Host-mdless-auth-challenge=; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0`;

	return json({ verified: true, email: accountRow.email }, {
		headers: {
			'Set-Cookie': [setCookieSession, clearChallenge].join(', ')
		}
	});
};
