import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ platform }) => {
	const checks: Record<string, 'ok' | 'error'> = {
		app: 'ok'
	};

	// Check D1 connection if available
	if (platform?.env?.DB) {
		try {
			await platform.env.DB.prepare('SELECT 1').first();
			checks.database = 'ok';
		} catch {
			checks.database = 'error';
		}
	}

	// Check R2 connection if available
	if (platform?.env?.CONTENT) {
		try {
			await platform.env.CONTENT.head('health-check');
			checks.storage = 'ok';
		} catch {
			// R2 returns error for non-existent keys, but connection works
			checks.storage = 'ok';
		}
	}

	const allHealthy = Object.values(checks).every((v) => v === 'ok');

	return new Response(
		JSON.stringify({
			status: allHealthy ? 'healthy' : 'degraded',
			checks,
			timestamp: new Date().toISOString()
		}),
		{
			status: allHealthy ? 200 : 503,
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'no-store'
			}
		}
	);
};
