// Core types for mdless

export interface Paste {
	id: string;
	slug: string;
	userId?: string;
	isPrivate: boolean;
	sizeBytes: number;
	createdAt: number;
	expiresAt?: number;
}

export interface PasteWithContent extends Paste {
	content: string;
}

export interface User {
	id: string;
	provider: 'google' | 'apple';
	providerId: string;
	email?: string;
	displayName?: string;
	createdAt: number;
	lastLoginAt: number;
}

export interface CreatePasteRequest {
	content: string;
	customSlug?: string;
	isPrivate?: boolean;
}

export interface CreatePasteResponse {
	slug: string;
	url: string;
	rawUrl: string;
	createdAt: string;
	expiresAt?: string;
}

export interface PasteResponse {
	slug: string;
	content: string;
	sizeBytes: number;
	createdAt: string;
	isPrivate: boolean;
	isOwner?: boolean;
}

export interface UserPastesResponse {
	pastes: Array<{
		slug: string;
		sizeBytes: number;
		isPrivate: boolean;
		createdAt: string;
	}>;
	pagination: {
		page: number;
		limit: number;
		total: number;
		hasMore: boolean;
	};
}

export interface ApiError {
	error: string;
	code?: string;
}
