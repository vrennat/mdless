import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createPaste, DEFAULT_EXPIRY_DAYS } from '$lib/server/db';
import { generateUniqueSlug, isValidCustomSlug, isSlugAvailable } from '$lib/server/slug';
import { checkRateLimit, getClientIp } from '$lib/server/ratelimit';
import type { CreatePasteRequest, CreatePasteResponse, ApiError } from '$lib/types';

const MAX_CONTENT_SIZE = 256 * 1024; // 256KB

export const POST: RequestHandler = async ({ request, platform, url }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	const { DB, CONTENT } = platform.env;

	// Rate limiting - 10 pastes per minute per IP
	const clientIp = getClientIp(request, platform.env.ENVIRONMENT === 'development');
	const rateLimit = await checkRateLimit(platform.caches.default, clientIp, 'paste');

	if (!rateLimit.allowed) {
		throw error(429, {
			message: 'Too many requests. Please try again later.',
			// @ts-expect-error - Adding custom fields for rate limit info
			retryAfter: rateLimit.resetAt - Math.floor(Date.now() / 1000)
		});
	}

	let body: CreatePasteRequest;

	// Support both JSON and plain text
	const contentType = request.headers.get('content-type') || '';

	if (contentType.includes('application/json')) {
		try {
			body = await request.json();
		} catch {
			throw error(400, 'Invalid JSON');
		}
	} else {
		// Plain text - treat entire body as content
		const text = await request.text();
		body = { content: text };
	}

	// Validate content
	if (!body.content || typeof body.content !== 'string') {
		throw error(400, 'Content is required');
	}

	if (body.content.length === 0) {
		throw error(400, 'Content cannot be empty');
	}

	const contentSize = new TextEncoder().encode(body.content).length;
	if (contentSize > MAX_CONTENT_SIZE) {
		throw error(400, `Content exceeds maximum size of ${MAX_CONTENT_SIZE / 1024}KB`);
	}

	// Handle custom slug (would require auth in production)
	let slug: string;

	if (body.customSlug) {
		// For MVP, we don't have auth yet, so reject custom slugs
		throw error(401, 'Authentication required for custom slugs');
	} else {
		slug = await generateUniqueSlug(DB);
	}

	// Handle private pastes (would require auth in production)
	if (body.isPrivate) {
		throw error(401, 'Authentication required for private pastes');
	}

	// Create the paste
	const id = crypto.randomUUID();
	const expiresAt = Math.floor(Date.now() / 1000) + (DEFAULT_EXPIRY_DAYS * 86400);
	const paste = await createPaste(DB, CONTENT, {
		id,
		slug,
		content: body.content,
		userId: undefined,
		isPrivate: false,
		expiresAt
	});

	const baseUrl = url.origin;
	const response: CreatePasteResponse = {
		slug: paste.slug,
		url: `${baseUrl}/${paste.slug}`,
		rawUrl: `${baseUrl}/raw/${paste.slug}`,
		createdAt: new Date(paste.createdAt * 1000).toISOString(),
		expiresAt: new Date(expiresAt * 1000).toISOString()
	};

	return json(response, {
		status: 201,
		headers: {
			'X-RateLimit-Remaining': rateLimit.remaining.toString(),
			'X-RateLimit-Reset': rateLimit.resetAt.toString()
		}
	});
};
