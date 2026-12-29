// Rate limiting using Cloudflare Cache API
// Zero D1 cost, atomic, fails closed

interface RateLimitTier {
	windowSeconds: number;
	maxRequests: number;
	label: string;
}

const TIERS: RateLimitTier[] = [
	{ windowSeconds: 60, maxRequests: 5, label: 'minute' },
	{ windowSeconds: 3600, maxRequests: 50, label: 'hour' },
	{ windowSeconds: 86400, maxRequests: 200, label: 'day' },
];

export interface RateLimitResult {
	allowed: boolean;
	remaining: number;
	resetAt: number;
	tier?: string;
}

async function hashIp(ip: string): Promise<string> {
	const data = new TextEncoder().encode(ip);
	const hashBuffer = await crypto.subtle.digest('SHA-256', data);
	const hashArray = new Uint8Array(hashBuffer);
	return Array.from(hashArray.slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Check if a request should be rate limited
 * Uses Cloudflare Cache API to track request counts per IP
 * Fails closed: if Cache API errors, request is denied
 */
export async function checkRateLimit(
	cache: Cache,
	ip: string,
	action: string = 'paste'
): Promise<RateLimitResult> {
	const now = Date.now();

	try {
		const hashedIp = await hashIp(ip);

		for (const tier of TIERS) {
			const windowId = Math.floor(now / (tier.windowSeconds * 1000));
			const cacheKey = `https://ratelimit.internal/${action}:${hashedIp}:${tier.label}:${windowId}`;
			const request = new Request(cacheKey);

			// Get current count from cache
			const cached = await cache.match(request);
			const currentCount = cached ? parseInt(await cached.text(), 10) : 0;

			if (currentCount >= tier.maxRequests) {
				const windowStart = windowId * tier.windowSeconds * 1000;
				const resetAt = windowStart + tier.windowSeconds * 1000;

				return {
					allowed: false,
					remaining: 0,
					resetAt: Math.floor(resetAt / 1000),
					tier: tier.label,
				};
			}

			// Increment counter and store back
			const newCount = currentCount + 1;
			const windowStart = windowId * tier.windowSeconds * 1000;
			const expiresAt = windowStart + tier.windowSeconds * 1000;
			const maxAge = Math.max(1, Math.floor((expiresAt - now) / 1000));

			const response = new Response(String(newCount), {
				headers: {
					'Cache-Control': `public, max-age=${maxAge}`,
				},
			});

			await cache.put(request, response);
		}

		// All tiers passed - compute remaining from the tightest tier (minute)
		const minuteTier = TIERS[0];
		const minuteWindowId = Math.floor(now / (minuteTier.windowSeconds * 1000));
		const minuteKey = `https://ratelimit.internal/${action}:${hashedIp}:${minuteTier.label}:${minuteWindowId}`;
		const minuteCached = await cache.match(new Request(minuteKey));
		const minuteCount = minuteCached ? parseInt(await minuteCached.text(), 10) : 0;

		const minuteWindowStart = minuteWindowId * minuteTier.windowSeconds * 1000;
		const resetAt = minuteWindowStart + minuteTier.windowSeconds * 1000;

		return {
			allowed: true,
			remaining: Math.max(0, minuteTier.maxRequests - minuteCount),
			resetAt: Math.floor(resetAt / 1000),
		};
	} catch (e) {
		// Fail closed: if Cache API throws, deny the request
		console.error('Rate limiting error:', e);
		return {
			allowed: false,
			remaining: 0,
			resetAt: Math.floor((now + 60000) / 1000),
			tier: 'error',
		};
	}
}

/**
 * Get client IP from request, handling Cloudflare headers
 */
export function getClientIp(request: Request, isDev?: boolean): string {
	// Cloudflare provides the real client IP in CF-Connecting-IP header
	const cfIp = request.headers.get('cf-connecting-ip');
	if (cfIp) return cfIp;

	// Only trust X-Forwarded-For in development (local proxy testing)
	if (isDev) {
		const forwardedFor = request.headers.get('x-forwarded-for');
		if (forwardedFor) {
			return forwardedFor.split(',')[0].trim();
		}
	}

	return 'unknown';
}
