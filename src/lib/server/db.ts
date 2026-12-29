// Database operations for mdless

import type { Paste, User } from '$lib/types';

// D1Database and R2Bucket types are available globally via @cloudflare/workers-types

export const DEFAULT_EXPIRY_DAYS = 30;

export async function createPaste(
	db: D1Database,
	r2: R2Bucket,
	data: {
		id: string;
		slug: string;
		content: string;
		userId?: string;
		isPrivate?: boolean;
		expiresAt?: number;
	}
): Promise<Paste> {
	const sizeBytes = new TextEncoder().encode(data.content).length;
	const createdAt = Math.floor(Date.now() / 1000);

	// Store content in R2
	await r2.put(`pastes/${data.id}.md`, data.content, {
		httpMetadata: {
			contentType: 'text/markdown; charset=utf-8'
		}
	});

	// Store metadata in D1
	await db
		.prepare(
			'INSERT INTO pastes (id, slug, user_id, is_private, size_bytes, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
		)
		.bind(data.id, data.slug, data.userId ?? null, data.isPrivate ? 1 : 0, sizeBytes, createdAt, data.expiresAt ?? null)
		.run();

	return {
		id: data.id,
		slug: data.slug,
		userId: data.userId,
		isPrivate: data.isPrivate ?? false,
		sizeBytes,
		createdAt,
		expiresAt: data.expiresAt
	};
}

export async function getPasteBySlug(
	db: D1Database,
	r2: R2Bucket,
	slug: string
): Promise<{ paste: Paste; content: string } | null> {
	const row = await db
		.prepare('SELECT id, slug, user_id, is_private, size_bytes, created_at, expires_at FROM pastes WHERE slug = ?')
		.bind(slug)
		.first<{
			id: string;
			slug: string;
			user_id: string | null;
			is_private: number;
			size_bytes: number;
			created_at: number;
			expires_at: number | null;
		}>();

	if (!row) {
		return null;
	}

	const now = Math.floor(Date.now() / 1000);
	if (row.expires_at !== null && row.expires_at <= now) {
		return null;
	}

	// Get content from R2
	const object = await r2.get(`pastes/${row.id}.md`);
	if (!object) {
		return null;
	}

	const content = await object.text();

	return {
		paste: {
			id: row.id,
			slug: row.slug,
			userId: row.user_id ?? undefined,
			isPrivate: row.is_private === 1,
			sizeBytes: row.size_bytes,
			createdAt: row.created_at,
			expiresAt: row.expires_at ?? undefined
		},
		content
	};
}

export async function getPasteMetadataBySlug(db: D1Database, slug: string): Promise<Paste | null> {
	const row = await db
		.prepare('SELECT id, slug, user_id, is_private, size_bytes, created_at, expires_at FROM pastes WHERE slug = ?')
		.bind(slug)
		.first<{
			id: string;
			slug: string;
			user_id: string | null;
			is_private: number;
			size_bytes: number;
			created_at: number;
			expires_at: number | null;
		}>();

	if (!row) {
		return null;
	}

	const now = Math.floor(Date.now() / 1000);
	if (row.expires_at !== null && row.expires_at <= now) {
		return null;
	}

	return {
		id: row.id,
		slug: row.slug,
		userId: row.user_id ?? undefined,
		isPrivate: row.is_private === 1,
		sizeBytes: row.size_bytes,
		createdAt: row.created_at,
		expiresAt: row.expires_at ?? undefined
	};
}

export async function deletePaste(
	db: D1Database,
	r2: R2Bucket,
	slug: string,
	userId: string
): Promise<boolean> {
	const paste = await getPasteMetadataBySlug(db, slug);

	if (!paste || paste.userId !== userId) {
		return false;
	}

	// Delete from R2
	await r2.delete(`pastes/${paste.id}.md`);

	// Delete from D1
	await db.prepare('DELETE FROM pastes WHERE id = ?').bind(paste.id).run();

	return true;
}

export async function getUserPastes(
	db: D1Database,
	userId: string,
	page: number = 1,
	limit: number = 20
): Promise<{ pastes: Paste[]; total: number }> {
	const offset = (page - 1) * limit;

	const [countResult, pastesResult] = await Promise.all([
		db.prepare('SELECT COUNT(*) as count FROM pastes WHERE user_id = ?').bind(userId).first<{ count: number }>(),
		db
			.prepare(
				'SELECT id, slug, user_id, is_private, size_bytes, created_at FROM pastes WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
			)
			.bind(userId, limit, offset)
			.all<{
				id: string;
				slug: string;
				user_id: string | null;
				is_private: number;
				size_bytes: number;
				created_at: number;
			}>()
	]);

	const total = countResult?.count ?? 0;
	const pastes = (pastesResult.results ?? []).map((row) => ({
		id: row.id,
		slug: row.slug,
		userId: row.user_id ?? undefined,
		isPrivate: row.is_private === 1,
		sizeBytes: row.size_bytes,
		createdAt: row.created_at
	}));

	return { pastes, total };
}

export async function getOrCreateUser(
	db: D1Database,
	data: {
		provider: 'google' | 'apple';
		providerId: string;
		email?: string;
		displayName?: string;
	}
): Promise<User> {
	const now = Math.floor(Date.now() / 1000);

	// Try to find existing user
	const existing = await db
		.prepare('SELECT id, provider, provider_id, email, display_name, created_at, last_login_at FROM users WHERE provider = ? AND provider_id = ?')
		.bind(data.provider, data.providerId)
		.first<{
			id: string;
			provider: string;
			provider_id: string;
			email: string | null;
			display_name: string | null;
			created_at: number;
			last_login_at: number;
		}>();

	if (existing) {
		// Update last login
		await db
			.prepare('UPDATE users SET last_login_at = ?, email = COALESCE(?, email), display_name = COALESCE(?, display_name) WHERE id = ?')
			.bind(now, data.email ?? null, data.displayName ?? null, existing.id)
			.run();

		return {
			id: existing.id,
			provider: existing.provider as 'google' | 'apple',
			providerId: existing.provider_id,
			email: data.email ?? existing.email ?? undefined,
			displayName: data.displayName ?? existing.display_name ?? undefined,
			createdAt: existing.created_at,
			lastLoginAt: now
		};
	}

	// Create new user
	const id = crypto.randomUUID();
	await db
		.prepare('INSERT INTO users (id, provider, provider_id, email, display_name, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
		.bind(id, data.provider, data.providerId, data.email ?? null, data.displayName ?? null, now, now)
		.run();

	return {
		id,
		provider: data.provider,
		providerId: data.providerId,
		email: data.email,
		displayName: data.displayName,
		createdAt: now,
		lastLoginAt: now
	};
}

export async function deleteExpiredPastes(db: D1Database, r2: R2Bucket): Promise<number> {
	const now = Math.floor(Date.now() / 1000);

	// Find expired pastes
	const expired = await db
		.prepare('SELECT id FROM pastes WHERE expires_at IS NOT NULL AND expires_at <= ?')
		.bind(now)
		.all<{ id: string }>();

	const ids = expired.results ?? [];
	if (ids.length === 0) return 0;

	// Delete from R2
	await Promise.all(ids.map(({ id }) => r2.delete(`pastes/${id}.md`)));

	// Delete from D1
	const placeholders = ids.map(() => '?').join(',');
	await db
		.prepare(`DELETE FROM pastes WHERE id IN (${placeholders})`)
		.bind(...ids.map(({ id }) => id))
		.run();

	return ids.length;
}
