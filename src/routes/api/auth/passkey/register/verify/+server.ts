import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { verifyRegistrationResponse } from '@simplewebauthn/server';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { getRPID, base64URLEncode, isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';

export const POST: RequestHandler = async ({ request, platform, url, locals }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	// Email/session required before registration
	if (!locals.account) {
		throw error(401, 'Authentication required');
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
		if (trimmed.startsWith('__Host-mdless-reg-challenge=')) {
			challengeId = trimmed.slice('__Host-mdless-reg-challenge='.length);
			break;
		}
	}

	if (!challengeId) {
		throw error(400, 'No challenge found. Please try again.');
	}

	const now = Math.floor(Date.now() / 1000);

	// Look up challenge — must be registration type, not expired, and owned by this account
	const challengeRow = await DB
		.prepare('SELECT id, challenge, type, expires_at FROM auth_challenges WHERE id = ? AND type = ? AND expires_at > ? AND account_id = ?')
		.bind(challengeId, 'registration', now, locals.account.id)
		.first<{ id: string; challenge: string; type: string; expires_at: number }>();

	if (!challengeRow) {
		throw error(400, 'Invalid or expired challenge. Please try again.');
	}

	// Parse response body
	let response: RegistrationResponseJSON;
	try {
		response = await request.json();
	} catch {
		throw error(400, 'Invalid request body');
	}

	// Verify registration response
	let verification;
	try {
		verification = await verifyRegistrationResponse({
			response,
			expectedChallenge: challengeRow.challenge,
			expectedOrigin: appOrigin,
			expectedRPID: rpID
		});
	} catch {
		throw error(400, 'Registration verification failed');
	}

	if (!verification.verified || !verification.registrationInfo) {
		throw error(400, 'Registration verification failed');
	}

	// Atomically consume the challenge before storing credential
	const deleteResult = await DB
		.prepare('DELETE FROM auth_challenges WHERE id = ?')
		.bind(challengeId)
		.run();

	if (!deleteResult.meta.changes || deleteResult.meta.changes === 0) {
		throw error(400, 'Challenge already consumed');
	}

	const { credential } = verification.registrationInfo;

	// Store credential — use INSERT, not INSERT OR REPLACE, to detect conflicts
	const transports = credential.transports ? JSON.stringify(credential.transports) : null;
	const publicKeyB64 = base64URLEncode(new Uint8Array(credential.publicKey));

	const insertResult = await DB
		.prepare(
			'INSERT INTO passkey_credentials (id, account_id, public_key, counter, transports, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
		)
		.bind(credential.id, locals.account.id, publicKeyB64, credential.counter, transports, now, now)
		.run();

	if (!insertResult.meta.changes || insertResult.meta.changes === 0) {
		throw error(409, 'Credential already registered');
	}

	// Clear challenge cookie
	const clearChallenge = `__Host-mdless-reg-challenge=; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0`;

	return json({ verified: true }, {
		headers: {
			'Set-Cookie': clearChallenge
		}
	});
};
