import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateEmail, normalizeEmail } from '$lib/server/auth/email';
import { randomBase64URL, sha256Hex } from '$lib/server/auth/tokens';
import { checkRateLimit, getClientIp } from '$lib/server/ratelimit';
import { isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';

const TOKEN_EXPIRY_SECONDS = 15 * 60; // 15 minutes

export const POST: RequestHandler = async ({ request, platform, url }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	const { DB } = platform.env;

	// Same-origin check
	const origin = request.headers.get('Origin');
	const expectedOrigin = resolveAppOrigin(platform.env.APP_ORIGIN, url.origin);
	if (!origin || !isExpectedOrigin(origin, expectedOrigin)) {
		throw error(403, 'Cross-origin request rejected');
	}

	let body: { email?: string };
	try {
		body = await request.json();
	} catch {
		throw error(400, 'Invalid request body');
	}

	const validationError = validateEmail(body.email ?? '');
	if (validationError) {
		// Return generic response to avoid enumeration
		return json({ success: true, message: 'If the email is valid, a magic link has been sent.' });
	}

	const email = normalizeEmail(body.email!);
	const hashedEmail = await sha256Hex(email);

	// Rate limit per hashed email and IP
	const clientIp = getClientIp(request, platform.env.ENVIRONMENT === 'development');
	const emailRateLimitKey = `magic-link:${hashedEmail}`;
	const ipRateLimitKey = `magic-link:${clientIp}`;

	// Check email rate limit (3 per 15 min)
	const emailLimit = await checkRateLimit(platform.caches.default, emailRateLimitKey, 'magic-link-email');
	if (!emailLimit.allowed) {
		// Still return generic success to avoid enumeration
		return json({ success: true, message: 'If the email is valid, a magic link has been sent.' });
	}

	// Check IP rate limit (10 per 15 min)
	const ipLimit = await checkRateLimit(platform.caches.default, ipRateLimitKey, 'magic-link-ip');
	if (!ipLimit.allowed) {
		return json({ success: true, message: 'If the email is valid, a magic link has been sent.' });
	}

	// Generate token
	const rawToken = randomBase64URL(32);
	const tokenHash = await sha256Hex(rawToken);
	const now = Math.floor(Date.now() / 1000);
	const expiresAt = now + TOKEN_EXPIRY_SECONDS;
	const id = crypto.randomUUID();

	// Store token hash in D1
	await DB
		.prepare('INSERT INTO magic_links (id, email, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
		.bind(id, email, tokenHash, expiresAt, now)
		.run();

	// Build magic link URL
	const appOrigin = resolveAppOrigin(platform.env.APP_ORIGIN, url.origin);
	const magicLinkUrl = `${appOrigin}/login/verify?token=${encodeURIComponent(rawToken)}`;
	const emailFrom = platform.env.EMAIL_FROM || 'noreply@mdless.net';

	// Require EMAIL binding in both dev and prod
	if (!platform.env.EMAIL) {
		// Delete the token we just created since we can't send it
		await DB.prepare('DELETE FROM magic_links WHERE id = ?').bind(id).run();
		throw error(503, 'Email service unavailable');
	}

	try {
		await platform.env.EMAIL.send({
			from: emailFrom,
			to: email,
			subject: 'Your mdless magic link',
			text: `Click this link to sign in to mdless:\n\n${magicLinkUrl}\n\nThis link expires in 15 minutes.\n\nIf you didn't request this, you can safely ignore this email.`
		});
	} catch {
		// Send failed — delete token to prevent dangling tokens
		await DB.prepare('DELETE FROM magic_links WHERE id = ?').bind(id).run();
		throw error(503, 'Email service unavailable');
	}

	return json({ success: true, message: 'If the email is valid, a magic link has been sent.' });
};
