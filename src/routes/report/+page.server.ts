import { fail } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';

const REPORT_REASONS = ['spam', 'malware', 'illegal', 'harassment', 'other'] as const;

export const load: PageServerLoad = async ({ url }) => {
	const slug = url.searchParams.get('slug') || '';
	return { slug };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const formData = await request.formData();
		const slug = formData.get('slug')?.toString().trim();
		const reason = formData.get('reason')?.toString().trim();
		const details = formData.get('details')?.toString().trim();

		if (!slug) {
			return fail(400, { error: 'Paste URL or slug is required', slug, reason, details });
		}

		if (!reason || !REPORT_REASONS.includes(reason as typeof REPORT_REASONS[number])) {
			return fail(400, { error: 'Please select a valid reason', slug, reason, details });
		}

		// MVP: Log to console (captured by Cloudflare observability)
		console.log('[ABUSE_REPORT]', JSON.stringify({
			slug,
			reason,
			details: details || '',
			timestamp: new Date().toISOString()
		}));

		return { success: true };
	}
};
