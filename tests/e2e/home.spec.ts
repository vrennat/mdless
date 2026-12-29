import { test, expect } from '@playwright/test';

test.describe('Home Page', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('textarea')).not.toHaveValue('');
	});

	test('displays the editor', async ({ page }) => {
		// Check for the main headline
		await expect(page.locator('h1.editor-title')).toContainText('Instant markdown sharing');
		await expect(page.locator('textarea')).toBeVisible();
	});

	test('shows stats when content entered', async ({ page }) => {
		const textarea = page.locator('textarea');
		// Click textarea to trigger focus handler which clears example content
		await textarea.click();
		await textarea.fill('# Hello World\n\nThis is some content.');
		// Stats remain in the accessibility tree on compact mobile layouts.
		await expect(page.locator('.stats')).toContainText('words');
	});

	test('has import file button', async ({ page }) => {
		await expect(page.getByRole('button', { name: /Import File/i })).toBeVisible();
	});

	test('has create link button', async ({ page }) => {
		await expect(page.getByRole('button', { name: /Create Link/i })).toBeVisible();
	});

	test('create button is disabled when textarea is empty', async ({ page }) => {
		await page.goto('/?new');
		const textarea = page.locator('textarea');
		await textarea.fill('');

		const createBtn = page.getByRole('button', { name: /Create Link/i });
		await expect(createBtn).toBeDisabled();
	});

	test('create button is enabled when textarea has content', async ({ page }) => {
		const textarea = page.locator('textarea');
		await textarea.click();
		await textarea.fill('# Hello');

		const createBtn = page.getByRole('button', { name: /Create Link/i });
		await expect(createBtn).toBeEnabled();
	});

	test('shows local pager and explicit sharing commands', async ({ page }) => {
		const examples = page.locator('.cli-section pre code');
		await expect(examples.first()).toContainText('mdless README.md');
		await expect(examples.nth(1)).toContainText('mdless share README.md');
	});

	test('has preview toggle', async ({ page }) => {
		const viewport = page.viewportSize();
		if (viewport && viewport.width <= 767) {
			await expect(page.locator('.mobile-tab-bar')).toBeVisible();
			await expect(page.getByRole('button', { name: 'Preview', exact: true })).toBeVisible();
			return;
		}

		const previewToggle = page.locator('button.preview-toggle');
		await expect(previewToggle).toBeVisible();
		await expect(previewToggle).toHaveAttribute('aria-pressed', 'true');
		await previewToggle.click();
		await expect(previewToggle).toHaveAttribute('aria-pressed', 'false');
		await previewToggle.click();
		await expect(previewToggle).toHaveAttribute('aria-pressed', 'true');
	});

	test('keyboard shortcuts modal opens with ? button', async ({ page }) => {
		// Click the help button in header
		const helpBtn = page.locator('button[aria-label="Keyboard shortcuts"]');
		await helpBtn.click();

		// Modal should open (uses modal-backdrop class)
		await expect(page.locator('.modal-backdrop')).toBeVisible();
		await expect(page.locator('#shortcuts-title')).toContainText('Keyboard Shortcuts');
	});
});

test.describe('Navigation', () => {
	test('logo links to home', async ({ page }) => {
		await page.goto('/');
		const logo = page.locator('a.logo');
		await expect(logo).toHaveAttribute('href', '/');
	});

	test('new link button visible on non-home pages', async ({ page }) => {
		// Go to a non-home page (like terms)
		await page.goto('/terms');
		const newBtn = page.locator('a[aria-label="Create new link"]');
		await expect(newBtn).toBeVisible();
		await expect(newBtn).toHaveAttribute('href', '/?new');
	});
});

test.describe('Responsive Design', () => {
	test('mobile viewport shows proper layout', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 667 });
		await page.goto('/');

		await expect(page.locator('textarea')).toBeVisible();
		await expect(page.getByRole('button', { name: /Create Link/i })).toBeVisible();
	});

	test('tablet viewport shows proper layout', async ({ page }) => {
		await page.setViewportSize({ width: 768, height: 1024 });
		await page.goto('/');

		await expect(page.locator('textarea')).toBeVisible();
	});
});
