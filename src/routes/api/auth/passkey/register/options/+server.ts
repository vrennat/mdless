import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateRegistrationOptions } from '@simplewebauthn/server';
import type { AuthenticatorTransportFuture } from '@simplewebauthn/server';
import { getRPID, isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';

const CHALLENGE_COOKIE_MAX_AGE = 120; // 2 minutes

export const POST: RequestHandler = async ({ platform, url, locals, request }) => {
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

	// Get existing credentials for this account to exclude them
	const existingCreds = await DB
		.prepare('SELECT id, transports FROM passkey_credentials WHERE account_id = ?')
		.bind(locals.account.id)
		.all<{ id: string; transports: string | null }>();

	const excludeCredentials = (existingCreds.results ?? []).map((cred) => ({
		id: cred.id,
		transports: cred.transports ? (JSON.parse(cred.transports) as AuthenticatorTransportFuture[]) : undefined
	}));

	// Generate registration options
	const options = await generateRegistrationOptions({
		rpName: 'mdless',
		rpID,
		userName: locals.account.email,
		userDisplayName: locals.account.email,
		attestationType: 'none',
		excludeCredentials,
		authenticatorSelection: {
			residentKey: 'required',
			userVerification: 'required'
		}
	});

	// Store challenge in D1, linked to this account
	const challengeId = crypto.randomUUID();
	const now = Math.floor(Date.now() / 1000);
	const challengeExpiresAt = now + CHALLENGE_COOKIE_MAX_AGE;

	await DB
		.prepare('INSERT INTO auth_challenges (id, account_id, challenge, type, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
		.bind(challengeId, locals.account.id, options.challenge, 'registration', challengeExpiresAt, now)
		.run();

	// Set short-lived HttpOnly challenge cookie — distinct name from auth
	const cookieExpires = new Date(challengeExpiresAt * 1000);
	const challengeCookie = `__Host-mdless-reg-challenge=${challengeId}; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=${cookieExpires.toUTCString()}; Max-Age=${CHALLENGE_COOKIE_MAX_AGE}`;

	return json(options, {
		headers: {
			'Set-Cookie': challengeCookie
		}
	});
};
