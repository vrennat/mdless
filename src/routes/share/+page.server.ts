import { redirect, fail } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { createPaste, DEFAULT_EXPIRY_DAYS } from '$lib/server/db';
import { generateUniqueSlug } from '$lib/server/slug';
import { checkRateLimit, getClientIp } from '$lib/server/ratelimit';

const MAX_CONTENT_SIZE = 256 * 1024; // 256KB - must match api/paste limit

// Handle PWA share target
export const load: PageServerLoad = async ({ url }) => {
	// Get shared content from URL params (for GET requests)
	const content = url.searchParams.get('content') || url.searchParams.get('text') || '';
	const title = url.searchParams.get('title') || '';

	return {
		content: title ? `# ${title}\n\n${content}` : content
	};
};

export const actions: Actions = {
	default: async ({ request, platform }) => {
		if (!platform?.env) {
			return { error: 'Platform environment not available' };
		}

		const { DB, CONTENT } = platform.env;

		const clientIp = getClientIp(request, platform.env.ENVIRONMENT === 'development');
		const rateLimit = await checkRateLimit(platform.caches.default, clientIp, 'paste');
		if (!rateLimit.allowed) {
			return fail(429, { error: 'Too many requests. Please try again later.' });
		}

		const formData = await request.formData();

		let content = '';

		// Handle file upload
		const file = formData.get('file') as File | null;
		if (file && file.size > 0) {
			// Validate file size BEFORE reading to prevent memory exhaustion
			if (file.size > MAX_CONTENT_SIZE) {
				return fail(400, { error: `File too large. Maximum size is ${MAX_CONTENT_SIZE / 1024}KB` });
			}
			content = await file.text();
		} else {
			// Handle text content
			content = formData.get('content')?.toString() || '';
		}

		if (!content.trim()) {
			return fail(400, { error: 'No content provided' });
		}

		// Double-check content size (for text input)
		const contentSize = new TextEncoder().encode(content).length;
		if (contentSize > MAX_CONTENT_SIZE) {
			return fail(400, { error: `Content too large. Maximum size is ${MAX_CONTENT_SIZE / 1024}KB` });
		}

		// Create the paste
		const id = crypto.randomUUID();
		const slug = await generateUniqueSlug(DB);
		const expiresAt = Math.floor(Date.now() / 1000) + (DEFAULT_EXPIRY_DAYS * 86400);

		await createPaste(DB, CONTENT, {
			id,
			slug,
			content,
			userId: undefined,
			isPrivate: false,
			expiresAt
		});

		throw redirect(303, `/${slug}`);
	}
};
