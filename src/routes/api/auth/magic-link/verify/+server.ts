import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	isExpectedOrigin,
	randomBase64URL,
	resolveAppOrigin,
	serializeSessionCookie,
	sha256Hex,
} from '$lib/server/auth/tokens';
import { checkRateLimit, getClientIp } from '$lib/server/ratelimit';

interface VerifyMagicLinkBody {
	token?: string;
}

export const POST: RequestHandler = async ({ url, platform, request }) => {
	if (!platform?.env) throw error(500, 'Platform environment not available');

	const origin = request.headers.get('origin');
	const expectedOrigin = resolveAppOrigin(platform.env.APP_ORIGIN, url.origin);
	if (!origin || !isExpectedOrigin(origin, expectedOrigin)) {
		throw error(403, 'Cross-origin request rejected');
	}

	let body: VerifyMagicLinkBody;
	try {
		body = await request.json();
	} catch {
		throw error(400, 'Invalid request body');
	}
	if (!body.token) throw error(400, 'Missing magic-link token');

	const clientIp = getClientIp(request, platform.env.ENVIRONMENT === 'development');
	const ipLimit = await checkRateLimit(
		platform.caches.default,
		`magic-link-verify:${clientIp}`,
		'magic-link-verify',
	);
	if (!ipLimit.allowed) throw error(429, 'Too many requests');

	const { DB } = platform.env;
	const now = Math.floor(Date.now() / 1000);
	const tokenHash = await sha256Hex(body.token);

	// This conditional update is the atomic one-time-use gate.
	const consumeResult = await DB
		.prepare(
			'UPDATE magic_links SET consumed_at = ? WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?',
		)
		.bind(now, tokenHash, now)
		.run();
	if (!consumeResult.meta.changes) throw error(400, 'Invalid or expired magic link');

	const link = await DB
		.prepare('SELECT email FROM magic_links WHERE token_hash = ?')
		.bind(tokenHash)
		.first<{ email: string }>();
	if (!link) throw error(400, 'Invalid or expired magic link');

	const existingAccount = await DB
		.prepare('SELECT id FROM accounts WHERE email = ?')
		.bind(link.email)
		.first<{ id: string }>();
	const accountId = existingAccount?.id ?? crypto.randomUUID();

	if (existingAccount) {
		await DB.prepare('UPDATE accounts SET last_login_at = ? WHERE id = ?')
			.bind(now, accountId)
			.run();
	} else {
		await DB
			.prepare('INSERT INTO accounts (id, email, created_at, last_login_at) VALUES (?, ?, ?, ?)')
			.bind(accountId, link.email, now, now)
			.run();
	}

	const rawSessionToken = randomBase64URL(32);
	const sessionExpiresAt = now + 30 * 24 * 60 * 60;
	await DB
		.prepare(
			'INSERT INTO sessions (id, account_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
		)
		.bind(
			crypto.randomUUID(),
			accountId,
			await sha256Hex(rawSessionToken),
			now,
			sessionExpiresAt,
		)
		.run();

	return json(
		{ success: true },
		{
			headers: {
				'Set-Cookie': serializeSessionCookie(
					rawSessionToken,
					new Date(sessionExpiresAt * 1000),
				),
			},
		},
	);
};
