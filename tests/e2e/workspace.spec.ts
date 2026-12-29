import { expect, test } from '@playwright/test';

async function replaceEditorContent(page: import('@playwright/test').Page, content: string): Promise<void> {
	const editor = page.locator('.cm-content');
	// Not fill(): the live preview hides Markdown markers, and in WebKit fill() can leave a hidden '# ' behind.
	await editor.click();
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
	await page.keyboard.press('Backspace');
	await expect(editor).toHaveText('');
	await editor.click();
	await page.keyboard.insertText(content);
}

async function readActiveFileFromIndexedDb(
	page: import('@playwright/test').Page,
): Promise<{ content: string } | undefined> {
	return page.evaluate(async () => {
		const preferences = JSON.parse(localStorage.getItem('mdless-workspace-prefs') ?? '{}') as {
			activeFileId?: string;
		};
		if (!preferences.activeFileId) return undefined;

		return new Promise<{ content: string } | undefined>((resolve, reject) => {
			const request = indexedDB.open('mdless-workspace');
			request.onerror = () => reject(request.error);
			request.onsuccess = () => {
				const db = request.result;
				const getRequest = db.transaction('files', 'readonly').objectStore('files').get(preferences.activeFileId);
				getRequest.onerror = () => reject(getRequest.error);
				getRequest.onsuccess = () => {
					db.close();
					resolve(getRequest.result as { content: string } | undefined);
				};
			};
		});
	});
}

test.describe('Local-first workspace', () => {
	test('creates files and restores content and tabs after reload', async ({ page }) => {
		await page.goto('/workspace');
		await expect(page.locator('.cm-content')).toBeVisible();
		await expect(page.getByText('welcome.md', { exact: true }).first()).toBeVisible();
		await expect(page.locator('[role="tablist"]')).toBeHidden();

		await page.locator('.sidebar-btn[aria-label="New file"]').click();
		await expect(page.getByText('untitled.md', { exact: true }).first()).toBeVisible();
		await expect(page.locator('[role="tablist"]')).toBeVisible();
		await replaceEditorContent(page, '# Persistent draft\n\nSaved in IndexedDB.');
		await expect(page.getByText('Saved locally')).toBeVisible();
		await expect.poll(async () => (await readActiveFileFromIndexedDb(page))?.content)
			.toBe('# Persistent draft\n\nSaved in IndexedDB.');

		await page.reload();
		await expect(page.locator('.cm-content')).toContainText('Persistent draft');
		await expect(page.locator('[role="tab"]')).toHaveCount(2);
	});

	test('shares the active file through the public snapshot flow', async ({ page }) => {
		await page.route('**/api/link', async (route) => {
			await route.fulfill({
				status: 201,
				contentType: 'application/json',
				body: JSON.stringify({ url: 'https://mdless.net/public-snapshot' }),
			});
		});
		await page.goto('/workspace');
		await expect(page.getByRole('link', { name: 'Create new link' })).toHaveCount(0);
		await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
		await expect(page.getByRole('dialog')).toContainText('New file');
		await expect(page.getByRole('dialog')).not.toContainText('New link');
		await page.keyboard.press('Escape');
		await replaceEditorContent(page, '# Workspace snapshot');

		const shareRequest = page.waitForRequest('**/api/link');
		await page.getByRole('button', { name: 'Create public link' }).click();
		const request = await shareRequest;

		expect(request.postDataJSON()).toEqual({ content: '# Workspace snapshot' });
	});

	test('keeps large files editable in live preview', async ({ page }) => {
		await page.goto('/workspace');
		await expect(page.locator('.cm-content')).toBeVisible();
		const largeMarkdown = `# Large document\n\n${(`${'x'.repeat(1024)}\n`).repeat(110)}`;
		await replaceEditorContent(page, largeMarkdown);
		await expect(page.locator('.statusbar-center')).toContainText('KB');
		await expect.poll(async () => (await readActiveFileFromIndexedDb(page))?.content.length)
			.toBe(largeMarkdown.length);
		const savedFile = await readActiveFileFromIndexedDb(page);
		expect(savedFile?.content.startsWith('# Large document')).toBe(true);

		await page.locator('.cm-scroller').evaluate((scroller) => { scroller.scrollTop = 0; });
		const heading = page.locator('.cm-md-heading-1');
		await expect(heading).toHaveText('Large document');
		await expect.poll(() => heading.evaluate((element) => (element as HTMLElement).innerText)).toBe('Large document');
		await expect(heading).not.toContainText('# Large document');
		await heading.click();
		await expect(heading).toContainText('# Large document');
		await expect(page.getByRole('button', { name: /preview/i })).toHaveCount(0);
	});
});
