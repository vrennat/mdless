import { writable } from 'svelte/store';

export const focusMode = writable(false);
export const tocVisible = writable(false);

// Document context for unified header
export interface DocumentContext {
	title: string | null;
	slug: string;
	content: string;
	sizeBytes: number;
	createdAt: number;
	isPrivate: boolean;
}

export const documentContext = writable<DocumentContext | null>(null);
