import { describe, it, expect, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import { focusMode, tocVisible, documentContext, type DocumentContext } from '../../src/lib/stores/ui';

describe('ui stores', () => {
	beforeEach(() => {
		// Reset stores to default values
		focusMode.set(false);
		tocVisible.set(false);
		documentContext.set(null);
	});

	describe('focusMode', () => {
		it('starts as false', () => {
			expect(get(focusMode)).toBe(false);
		});

		it('can be set to true', () => {
			focusMode.set(true);
			expect(get(focusMode)).toBe(true);
		});

		it('can be toggled', () => {
			focusMode.update((v) => !v);
			expect(get(focusMode)).toBe(true);

			focusMode.update((v) => !v);
			expect(get(focusMode)).toBe(false);
		});
	});

	describe('tocVisible', () => {
		it('starts as false', () => {
			expect(get(tocVisible)).toBe(false);
		});

		it('can be set to true', () => {
			tocVisible.set(true);
			expect(get(tocVisible)).toBe(true);
		});

		it('can be toggled', () => {
			tocVisible.update((v) => !v);
			expect(get(tocVisible)).toBe(true);

			tocVisible.update((v) => !v);
			expect(get(tocVisible)).toBe(false);
		});
	});

	describe('documentContext', () => {
		it('starts as null', () => {
			expect(get(documentContext)).toBeNull();
		});

		it('can be set with document data', () => {
			const doc: DocumentContext = {
				title: 'Test Document',
				slug: 'test-slug',
				content: '# Hello World',
				sizeBytes: 123,
				createdAt: Date.now(),
				isPrivate: false
			};

			documentContext.set(doc);

			const current = get(documentContext);
			expect(current).not.toBeNull();
			expect(current?.title).toBe('Test Document');
			expect(current?.slug).toBe('test-slug');
			expect(current?.content).toBe('# Hello World');
			expect(current?.sizeBytes).toBe(123);
			expect(current?.isPrivate).toBe(false);
		});

		it('can handle null title', () => {
			const doc: DocumentContext = {
				title: null,
				slug: 'untitled',
				content: 'No heading',
				sizeBytes: 10,
				createdAt: Date.now(),
				isPrivate: false
			};

			documentContext.set(doc);

			const current = get(documentContext);
			expect(current?.title).toBeNull();
		});

		it('can handle private documents', () => {
			const doc: DocumentContext = {
				title: 'Private Doc',
				slug: 'private-123',
				content: 'Secret content',
				sizeBytes: 50,
				createdAt: Date.now(),
				isPrivate: true
			};

			documentContext.set(doc);

			expect(get(documentContext)?.isPrivate).toBe(true);
		});

		it('can be cleared back to null', () => {
			const doc: DocumentContext = {
				title: 'Test',
				slug: 'test',
				content: 'content',
				sizeBytes: 7,
				createdAt: Date.now(),
				isPrivate: false
			};

			documentContext.set(doc);
			expect(get(documentContext)).not.toBeNull();

			documentContext.set(null);
			expect(get(documentContext)).toBeNull();
		});

		it('can be updated with partial changes', () => {
			const doc: DocumentContext = {
				title: 'Original',
				slug: 'original',
				content: 'original content',
				sizeBytes: 16,
				createdAt: Date.now(),
				isPrivate: false
			};

			documentContext.set(doc);

			documentContext.update((current) => {
				if (current) {
					return { ...current, title: 'Updated Title' };
				}
				return current;
			});

			const updated = get(documentContext);
			expect(updated?.title).toBe('Updated Title');
			expect(updated?.slug).toBe('original');
		});
	});
});
