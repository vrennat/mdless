import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseSessionToken, sha256Hex, clearSessionCookie, isExpectedOrigin, resolveAppOrigin } from '$lib/server/auth/tokens';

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

	const cookieHeader = request.headers.get('cookie');
	const rawToken = parseSessionToken(cookieHeader);

	if (!rawToken) {
		// No session to delete
		return json({ success: true }, {
			headers: {
				'Set-Cookie': clearSessionCookie()
			}
		});
	}

	const tokenHash = await sha256Hex(rawToken);

	// Delete session from D1
	await DB
		.prepare('DELETE FROM sessions WHERE token_hash = ?')
		.bind(tokenHash)
		.run();

	return json({ success: true }, {
		headers: {
			'Set-Cookie': clearSessionCookie()
		}
	});
};
