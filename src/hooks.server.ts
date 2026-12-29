import type { Handle } from '@sveltejs/kit';
import { parseSessionToken, sha256Hex } from '$lib/server/auth/tokens';

const securityHeaders: Record<string, string> = {
	'X-Frame-Options': 'SAMEORIGIN',
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
};

function isProduction(platform: App.Platform | undefined): boolean {
	return platform?.env?.ENVIRONMENT === 'production';
}

export const handle: Handle = async ({ event, resolve }) => {
	// Resolve session from D1 when platform bindings exist
	const { platform } = event;

	if (platform?.env?.DB) {
		const cookieHeader = event.request.headers.get('cookie');
		const rawToken = parseSessionToken(cookieHeader);

		if (rawToken) {
			try {
				const tokenHash = await sha256Hex(rawToken);
				const now = Math.floor(Date.now() / 1000);

				const row = await platform.env.DB
					.prepare(
						'SELECT s.id AS session_id, s.account_id, s.expires_at, a.id, a.email, a.created_at, a.last_login_at FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.expires_at > ?'
					)
					.bind(tokenHash, now)
					.first<{
						session_id: string;
						account_id: string;
						expires_at: number;
						id: string;
						email: string;
						created_at: number;
						last_login_at: number;
					}>();

				if (row) {
					event.locals.account = {
						id: row.id,
						email: row.email,
						createdAt: row.created_at,
						lastLoginAt: row.last_login_at
					};
				}
			} catch (e) {
				// Don't break the request on session resolution errors
				console.error('Session resolution error:', e);
			}
		}
	}

	const response = await resolve(event);

	// Security headers
	for (const [header, value] of Object.entries(securityHeaders)) {
		response.headers.set(header, value);
	}

	// HSTS only in production
	if (isProduction(platform)) {
		response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
	}

	return response;
};
