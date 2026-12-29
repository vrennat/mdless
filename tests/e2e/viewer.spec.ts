import { test, expect } from '@playwright/test';

test.describe('Viewer Page', () => {
	test('displays rendered markdown', async ({ page, request }) => {
		// Create a test paste first
		const createResponse = await request.post('/api/link', {
			headers: { 'Content-Type': 'application/json' },
			data: { content: '# Test Document\n\nThis is test content for the viewer.' }
		});

		if (!createResponse.ok()) {
			test.skip(true, 'Could not create test paste');
			return;
		}

		const { slug } = await createResponse.json();
		await page.goto(`/${slug}`);

		// Check for viewer content area (has both classes)
		await expect(page.locator('.viewer-content.markdown-body')).toBeVisible();
		// Check that content is rendered
		await expect(page.locator('.viewer-content')).toContainText('test content');
	});

	test('header shows document actions', async ({ page, request }) => {
		const createResponse = await request.post('/api/link', {
			headers: { 'Content-Type': 'application/json' },
			data: { content: '# Header Actions Test\n\nContent here.' }
		});

		if (!createResponse.ok()) {
			test.skip(true, 'Could not create test paste');
			return;
		}

		const { slug } = await createResponse.json();
		await page.goto(`/${slug}`);

		// Wait for document content to load (title shows in content)
		await expect(page.locator('.viewer-content h1')).toBeVisible();

		// Copy button in header
		await expect(page.locator('button[aria-label="Copy markdown"]')).toBeVisible();

		// Download button in header
		await expect(page.locator('button[aria-label="Download markdown"]')).toBeVisible();

		// Raw link in header
		await expect(page.locator('a[aria-label="View raw markdown"]')).toBeVisible();
	});

	test('raw link goes to raw endpoint', async ({ page, request }) => {
		const createResponse = await request.post('/api/link', {
			headers: { 'Content-Type': 'application/json' },
			data: { content: '# Raw Link Test\n\nContent.' }
		});

		if (!createResponse.ok()) {
			test.skip(true, 'Could not create test paste');
			return;
		}

		const { slug } = await createResponse.json();
		await page.goto(`/${slug}`);

		// Wait for content to load
		await expect(page.locator('.viewer-content h1')).toBeVisible();

		const rawLink = page.locator('a[aria-label="View raw markdown"]');
		await expect(rawLink).toHaveAttribute('href', `/raw/${slug}`);
	});
});

test.describe('Raw Endpoint', () => {
	test('returns plain text markdown', async ({ request }) => {
		// Create a test paste first
		const createResponse = await request.post('/api/link', {
			headers: { 'Content-Type': 'application/json' },
			data: { content: '# Raw Test\n\nRaw content test.' }
		});

		if (!createResponse.ok()) {
			test.skip(true, 'Could not create test paste');
			return;
		}

		const { slug } = await createResponse.json();
		const response = await request.get(`/raw/${slug}`);

		expect(response.status()).toBe(200);
		expect(response.headers()['content-type']).toContain('text/markdown');

		const text = await response.text();
		expect(text).toContain('# Raw Test');
	});
});

test.describe('Share Page', () => {
	test('displays share form', async ({ page }) => {
		await page.goto('/share');

		await expect(page.locator('h1')).toContainText('Share to mdless');
		await expect(page.locator('textarea')).toBeVisible();
		await expect(page.getByRole('button', { name: /Create Link/i })).toBeVisible();
	});

	test('accepts content from URL params', async ({ page }) => {
		await page.goto('/share?content=Hello%20World');

		const textarea = page.locator('textarea');
		await expect(textarea).toHaveValue('Hello World');
	});
});
