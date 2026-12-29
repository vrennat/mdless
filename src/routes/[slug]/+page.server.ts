import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPasteBySlug } from '$lib/server/db';
import { renderMarkdownWithTimeout } from '$lib/markdown';

// Maximum size for server-side rendering to prevent Worker CPU timeouts
// Documents larger than this will be rendered on the client
const MAX_SERVER_RENDER_SIZE = 500 * 1024; // 500KB

export const load: PageServerLoad = async ({ params, platform, locals, setHeaders }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	const { DB, CONTENT } = platform.env;
	const { slug } = params;

	const result = await getPasteBySlug(DB, CONTENT, slug);

	if (!result) {
		throw error(404, 'Paste not found');
	}

	const { paste, content } = result;

	// Check if paste is private
	if (paste.isPrivate) {
		if (!locals.user || locals.user.id !== paste.userId) {
			throw error(403, 'This paste is private');
		}
	}

	// Set cache headers based on privacy
	if (paste.isPrivate) {
		setHeaders({ 'Cache-Control': 'private, no-store' });
	} else {
		setHeaders({ 'Cache-Control': 'public, max-age=60, s-maxage=3600' });
	}

	// For large documents, skip server-side rendering to prevent Worker CPU timeouts
	// Client will render these instead
	let renderedHtml: string | null = null;
	if (paste.sizeBytes <= MAX_SERVER_RENDER_SIZE) {
		try {
			renderedHtml = await renderMarkdownWithTimeout(content);
		} catch (e) {
			console.error('Server-side markdown rendering failed:', e);
			// Fall back to client-side rendering
			renderedHtml = null;
		}
	}

	// Extract title from first heading for OG meta tags (must be server-side for crawlers)
	const h1Match = content.match(/^#\s+(.+)$/m);
	const h2Match = !h1Match ? content.match(/^##?\s+(.+)$/m) : null;
	// Fall back to first non-empty line (truncated) if no heading found
	const firstLineMatch = !h1Match && !h2Match ? content.match(/^\s*(\S.{0,100})/m) : null;
	const title = h1Match ? h1Match[1].trim()
		: h2Match ? h2Match[1].trim()
		: firstLineMatch ? firstLineMatch[1].trim().slice(0, 60) + (firstLineMatch[1].length > 60 ? '\u2026' : '')
		: null;

	// Extract a description snippet from the first paragraph of content (skip headings)
	const descriptionMatch = content.match(/^(?!#)\s*(\S.{0,200})/m);
	const description = descriptionMatch ? descriptionMatch[1].trim() : null;

	return {
		slug: paste.slug,
		content,
		renderedHtml,
		title,
		description,
		sizeBytes: paste.sizeBytes,
		createdAt: paste.createdAt,
		isPrivate: paste.isPrivate,
		isOwner: locals.user?.id === paste.userId
	};
};
