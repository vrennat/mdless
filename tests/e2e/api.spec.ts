import { test, expect } from '@playwright/test';

// Run API tests serially to avoid rate limiting (10 requests/minute per IP)
test.describe.configure({ mode: 'serial' });

test.describe('API - Create Link', () => {
	test('creates a paste with JSON body', async ({ request }) => {
		const response = await request.post('/api/link', {
			headers: {
				'Content-Type': 'application/json'
			},
			data: {
				content: '# Test Paste\n\nThis is a test.'
			}
		});

		// Handle rate limiting gracefully
		if (response.status() === 429) {
			test.skip(true, 'Rate limited - skipping');
			return;
		}

		expect(response.status()).toBe(201);

		const data = await response.json();
		expect(data).toHaveProperty('slug');
		expect(data).toHaveProperty('url');
		expect(data).toHaveProperty('rawUrl');
		expect(data).toHaveProperty('createdAt');
		expect(data.slug).toMatch(/^[a-z0-9]{8}$/);
	});

	test('rejects empty content', async ({ request }) => {
		const response = await request.post('/api/link', {
			headers: {
				'Content-Type': 'application/json'
			},
			data: {
				content: ''
			}
		});

		// Handle rate limiting gracefully
		if (response.status() === 429) {
			test.skip(true, 'Rate limited - skipping');
			return;
		}

		expect(response.status()).toBe(400);
	});

	test('rejects request without content', async ({ request }) => {
		const response = await request.post('/api/link', {
			headers: {
				'Content-Type': 'application/json'
			},
			data: {}
		});

		if (response.status() === 429) {
			test.skip(true, 'Rate limited - skipping');
			return;
		}

		expect(response.status()).toBe(400);
	});

	test('rejects custom slugs without auth', async ({ request }) => {
		const response = await request.post('/api/link', {
			headers: {
				'Content-Type': 'application/json'
			},
			data: {
				content: '# Test',
				customSlug: 'my-custom-slug'
			}
		});

		if (response.status() === 429) {
			test.skip(true, 'Rate limited - skipping');
			return;
		}

		expect(response.status()).toBe(401);
	});

	test('rejects private pastes without auth', async ({ request }) => {
		const response = await request.post('/api/link', {
			headers: {
				'Content-Type': 'application/json'
			},
			data: {
				content: '# Test',
				isPrivate: true
			}
		});

		if (response.status() === 429) {
			test.skip(true, 'Rate limited - skipping');
			return;
		}

		expect(response.status()).toBe(401);
	});
});

test.describe('API - Get Link', () => {
	test('retrieves a paste by slug', async ({ request }) => {
		// Create a test paste first
		const createResponse = await request.post('/api/link', {
			headers: { 'Content-Type': 'application/json' },
			data: { content: '# API Test Paste\n\nContent for testing.' }
		});

		if (createResponse.status() === 429) {
			test.skip(true, 'Rate limited - skipping');
			return;
		}

		const { slug: testSlug } = await createResponse.json();
		const response = await request.get(`/api/link/${testSlug}`);

		expect(response.status()).toBe(200);

		const data = await response.json();
		expect(data).toHaveProperty('slug', testSlug);
		expect(data).toHaveProperty('content');
		expect(data).toHaveProperty('sizeBytes');
		expect(data).toHaveProperty('createdAt');
		expect(data.content).toContain('# API Test Paste');
	});

	test('returns 404 for non-existent paste', async ({ request }) => {
		const response = await request.get('/api/link/non-existent-slug-12345');

		expect(response.status()).toBe(404);
	});
});

test.describe('API - Delete Link', () => {
	test('requires authentication', async ({ request }) => {
		const response = await request.delete('/api/link/any-slug');

		expect(response.status()).toBe(401);
	});
});

test.describe('API - User Links', () => {
	test('requires authentication', async ({ request }) => {
		const response = await request.get('/api/user/pastes');

		expect(response.status()).toBe(401);
	});
});
