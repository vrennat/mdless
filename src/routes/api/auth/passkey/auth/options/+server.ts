import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateAuthenticationOptions } from '@simplewebauthn/server';
import { getRPID, isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';

const CHALLENGE_COOKIE_MAX_AGE = 120; // 2 minutes

export const POST: RequestHandler = async ({ platform, url, request }) => {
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

	// Generate authentication options for discoverable credentials
	const options = await generateAuthenticationOptions({
		rpID,
		userVerification: 'required'
	});

	// Store challenge in D1 (no account_id yet — pre-auth)
	const challengeId = crypto.randomUUID();
	const now = Math.floor(Date.now() / 1000);
	const challengeExpiresAt = now + CHALLENGE_COOKIE_MAX_AGE;

	await DB
		.prepare('INSERT INTO auth_challenges (id, account_id, challenge, type, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
		.bind(challengeId, null, options.challenge, 'authentication', challengeExpiresAt, now)
		.run();

	// Set short-lived HttpOnly challenge cookie — distinct name from registration
	const cookieExpires = new Date(challengeExpiresAt * 1000);
	const challengeCookie = `__Host-mdless-auth-challenge=${challengeId}; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=${cookieExpires.toUTCString()}; Max-Age=${CHALLENGE_COOKIE_MAX_AGE}`;

	return json(options, {
		headers: {
			'Set-Cookie': challengeCookie
		}
	});
};
