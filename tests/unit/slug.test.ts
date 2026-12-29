import { describe, it, expect, vi } from 'vitest';
import { generateSlug, generateHumanSlug, isValidCustomSlug } from '$lib/server/slug';

describe('generateSlug', () => {
	it('generates a base36 slug of 8 characters', () => {
		const slug = generateSlug();
		expect(slug).toMatch(/^[a-z0-9]{8}$/);
	});

	it('generates different slugs on each call', () => {
		const slugs = new Set();
		for (let i = 0; i < 100; i++) {
			slugs.add(generateSlug());
		}
		// Should have high uniqueness (at least 90% unique in 100 calls)
		expect(slugs.size).toBeGreaterThan(90);
	});

	it('generates lowercase slugs only', () => {
		for (let i = 0; i < 50; i++) {
			const slug = generateSlug();
			expect(slug).toBe(slug.toLowerCase());
		}
	});
});

describe('generateHumanSlug', () => {
	it('generates a slug in adjective-verb-noun format', () => {
		const slug = generateHumanSlug();
		const parts = slug.split('-');
		expect(parts).toHaveLength(3);
		expect(slug).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
	});
});

describe('isValidCustomSlug', () => {
	it('accepts valid slugs', () => {
		expect(isValidCustomSlug('my-readme')).toBe(true);
		expect(isValidCustomSlug('project-docs')).toBe(true);
		expect(isValidCustomSlug('abc')).toBe(true);
		expect(isValidCustomSlug('a1b2c3')).toBe(true);
		expect(isValidCustomSlug('my-cool-project-readme')).toBe(true);
	});

	it('rejects slugs that are too short', () => {
		expect(isValidCustomSlug('ab')).toBe(false);
		expect(isValidCustomSlug('a')).toBe(false);
		expect(isValidCustomSlug('')).toBe(false);
	});

	it('rejects slugs with invalid characters', () => {
		expect(isValidCustomSlug('my_readme')).toBe(false);
		expect(isValidCustomSlug('My-Readme')).toBe(false);
		expect(isValidCustomSlug('my readme')).toBe(false);
		expect(isValidCustomSlug('my.readme')).toBe(false);
		expect(isValidCustomSlug('my@readme')).toBe(false);
	});

	it('rejects slugs starting or ending with hyphen', () => {
		expect(isValidCustomSlug('-readme')).toBe(false);
		expect(isValidCustomSlug('readme-')).toBe(false);
		expect(isValidCustomSlug('-readme-')).toBe(false);
	});

	it('rejects slugs with consecutive hyphens', () => {
		expect(isValidCustomSlug('my--readme')).toBe(false);
		expect(isValidCustomSlug('a---b')).toBe(false);
	});

	it('rejects slugs that are too long', () => {
		const longSlug = 'a'.repeat(65);
		expect(isValidCustomSlug(longSlug)).toBe(false);
	});

	it('accepts maximum length slugs', () => {
		const maxSlug = 'a'.repeat(64);
		expect(isValidCustomSlug(maxSlug)).toBe(true);
	});
});
