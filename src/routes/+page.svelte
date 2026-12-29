<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { normalizeMarkdown } from '$lib/clipboard';
	import Icon from '$lib/components/Icon.svelte';
	import { renderMarkdown, highlightCodeBlocks } from '$lib/markdown';
	import { toasts } from '$lib/stores/toast';
	import { onMount } from 'svelte';

	const DRAFT_KEY = 'mdless-draft';
	const ACTIVE_TAB_KEY = 'mdless-active-tab';
	const AUTOSAVE_INTERVAL = 5000; // 5 seconds
	const MIN_TEXTAREA_HEIGHT = 200;
	const HIGHLIGHT_DEBOUNCE = 300; // ms to wait before highlighting
	const RENDER_DEBOUNCE = 300; // ms to wait before rendering preview
	const LARGE_DOC_THRESHOLD = 50 * 1024; // 50KB - disable live preview above this

	// Sample markdown to show as example (clears on focus)
	const SAMPLE_MARKDOWN = `# How to Reset the Router

1. Unplug it
2. Wait 10 seconds (actually count)
3. Plug it back in
4. Wait for the light to turn **green**

> If it doesn't work, try steps 1-4 again but *angrier*

Last updated: today, probably`;

	let content = $state('');
	let isSubmitting = $state(false);
	let error = $state<string | null>(null);
	let fileInput: HTMLInputElement;
	let lastSaved = $state<Date | null>(null);
	let hasDraft = $state(false);
	let showPreview = $state(true);
	let activeTab = $state<'write' | 'preview'>('write');
	let textareaEl: HTMLTextAreaElement;
	let previewEl = $state<HTMLDivElement>();
	let showingExample = $state(false);
	let copiedCli = $state<string | null>(null);
	let highlightTimeout: ReturnType<typeof setTimeout> | null = null;
	let renderTimeout: ReturnType<typeof setTimeout> | null = null;
	let debouncedContent = $state('');

	// Clear example content when user starts typing
	function handleFocus() {
		if (showingExample) {
			content = '';
			showingExample = false;
		}
	}

	// Handle mobile tab switching
	function handleTabChange(tab: 'write' | 'preview') {
		activeTab = tab;
		localStorage.setItem(ACTIVE_TAB_KEY, tab);
	}

	// Auto-resize textarea based on content (only in non-split mode)
	function autoResize() {
		if (!textareaEl) return;
		if (showPreview) {
			// In split mode, textarea has fixed height with scrollbar
			textareaEl.style.height = '';
			return;
		}
		textareaEl.style.height = 'auto';
		textareaEl.style.height = Math.max(textareaEl.scrollHeight, MIN_TEXTAREA_HEIGHT) + 'px';
	}

	// Reactively resize when content or split mode changes
	$effect(() => {
		content; // dependency
		showPreview; // dependency - re-evaluate when toggling split mode
		// Use setTimeout to ensure DOM has updated
		setTimeout(autoResize, 0);
	});

	// Debounced syntax highlighting for code blocks in preview
	$effect(() => {
		// Dependencies
		content;
		showPreview;

		// Clear pending highlight
		if (highlightTimeout) {
			clearTimeout(highlightTimeout);
		}

		// Schedule new highlight after debounce
		if (showPreview && previewEl) {
			const preview = previewEl;
			highlightTimeout = setTimeout(() => {
				void highlightCodeBlocks(preview);
			}, HIGHLIGHT_DEBOUNCE);
		}

		// Cleanup on effect re-run
		return () => {
			if (highlightTimeout) {
				clearTimeout(highlightTimeout);
			}
		};
	});

	// Word count helper
	function countWords(text: string): number {
		return text.trim() ? text.trim().split(/\s+/).length : 0;
	}

	// Derived stats
	let stats = $derived({
		bytes: new TextEncoder().encode(content).length,
		chars: content.length,
		words: countWords(content)
	});

	// Check if document is too large for live preview
	let isLargeDoc = $derived(stats.bytes > LARGE_DOC_THRESHOLD);

	// Debounce content updates for preview rendering
	$effect(() => {
		// Dependency
		content;

		// Clear pending render
		if (renderTimeout) {
			clearTimeout(renderTimeout);
		}

		// For large docs, increase debounce to reduce CPU usage
		const debounceTime = isLargeDoc ? 1000 : RENDER_DEBOUNCE;

		// Schedule new render after debounce
		renderTimeout = setTimeout(() => {
			debouncedContent = content;
		}, debounceTime);

		// Cleanup
		return () => {
			if (renderTimeout) {
				clearTimeout(renderTimeout);
			}
		};
	});

	// Rendered markdown (only computed when preview is shown, using debounced content)
	let renderedHtml = $derived(showPreview ? renderMarkdown(debouncedContent) : '');

	// Track if we've done initial load
	let initialized = $state(false);

	// Watch for ?new parameter (works with client-side navigation)
	$effect(() => {
		const isNewMode = $page.url.searchParams.has('new');
		if (isNewMode) {
			content = '';
			showPreview = false;
			showingExample = false;
			hasDraft = false;
			localStorage.removeItem(DRAFT_KEY);
			// Clean up URL without reload
			history.replaceState({}, '', '/');
			initialized = true;
		}
	});

	// Load draft from localStorage on mount
	onMount(() => {
		// Load content if not already initialized by ?new effect
		if (!initialized) {
			const savedDraft = localStorage.getItem(DRAFT_KEY);
			if (savedDraft) {
				content = savedDraft;
				hasDraft = true;
			} else {
				// Show example content if no draft exists
				content = SAMPLE_MARKDOWN;
				showingExample = true;
			}
			initialized = true;
		}

		// Initialize debounced content to match current content (avoid flash of empty preview)
		debouncedContent = content;

		// Load active tab preference
		const savedTab = localStorage.getItem(ACTIVE_TAB_KEY) as 'write' | 'preview' | null;
		if (savedTab === 'write' || savedTab === 'preview') {
			activeTab = savedTab;
		}

		// Set up autosave interval (don't save example content)
		const interval = setInterval(() => {
			if (content.trim() && !showingExample) {
				localStorage.setItem(DRAFT_KEY, content);
				lastSaved = new Date();
			}
		}, AUTOSAVE_INTERVAL);

		// Warn before leaving with unsaved content (not for example)
		const handleBeforeUnload = (e: BeforeUnloadEvent) => {
			if (content.trim() && !isSubmitting && !showingExample) {
				e.preventDefault();
				return '';
			}
		};
		window.addEventListener('beforeunload', handleBeforeUnload);

		return () => {
			clearInterval(interval);
			window.removeEventListener('beforeunload', handleBeforeUnload);
		};
	});

	// Normalize pasted content from Slack, Notion, etc.
	function handlePaste(event: ClipboardEvent) {
		const pastedText = event.clipboardData?.getData('text/plain');
		if (pastedText) {
			// Let the paste happen, then normalize
			setTimeout(() => {
				content = normalizeMarkdown(content);
			}, 0);
		}
	}

	async function handleSubmit() {
		if (!content.trim()) {
			error = 'Please enter some markdown content';
			return;
		}

		isSubmitting = true;
		error = null;

		try {
			const response = await fetch('/api/link', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ content })
			});

			if (!response.ok) {
				const data = (await response.json()) as { message?: string };
				throw new Error(data.message || 'Failed to create paste');
			}

			const data = (await response.json()) as { slug: string };

			// Clear draft on successful submission
			localStorage.removeItem(DRAFT_KEY);

			toasts.success('Paste created successfully!');
			goto(`/${data.slug}`);
		} catch (e) {
			error = e instanceof Error ? e.message : 'An error occurred';
			toasts.error(error);
		} finally {
			isSubmitting = false;
		}
	}

	function handleFileImport() {
		fileInput?.click();
	}

	async function handleFileChange(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];

		if (!file) return;

		try {
			const text = await file.text();
			content = text;
			toasts.success(`Imported ${file.name}`);
		} catch {
			error = 'Failed to read file';
			toasts.error(error);
		}

		// Reset input
		input.value = '';
	}

	function handleKeydown(event: KeyboardEvent) {
		// Cmd/Ctrl + Enter to submit
		if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
			event.preventDefault();
			handleSubmit();
		}
	}

	function clearDraft() {
		content = '';
		localStorage.removeItem(DRAFT_KEY);
		hasDraft = false;
		toasts.info('Draft cleared');
	}

	function dismissError() {
		error = null;
	}

	async function copyCliCommand(command: string, id: string) {
		try {
			await navigator.clipboard.writeText(command);
			copiedCli = id;
			setTimeout(() => (copiedCli = null), 2000);
		} catch {
			toasts.error('Failed to copy');
		}
	}

</script>

<svelte:head>
	<title>mdless - Instant markdown sharing</title>
	<meta name="description" content="A fast, free markdown pager for the web. Paste markdown, get a shareable link. No signup required." />

	<!-- OpenGraph -->
	<meta property="og:title" content="mdless - Instant markdown sharing" />
	<meta property="og:description" content="A fast, free markdown pager for the web. Paste markdown, get a shareable link. No signup required." />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://mdless.net" />
	<meta property="og:image" content="https://mdless.net/og-image.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />

	<!-- Twitter Card -->
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="mdless - Instant markdown sharing" />
	<meta name="twitter:description" content="A fast, free markdown pager for the web. Paste markdown, get a shareable link." />
	<meta name="twitter:image" content="https://mdless.net/og-image.png" />
</svelte:head>

<div class="editor-container" class:split-mode={showPreview}>
	<div class="editor-header">
		<div class="editor-header-content">
			<h1 class="editor-title">Instant markdown sharing</h1>
			<p class="text-muted">Beautiful rendering. No signup. Just paste and share.</p>
		</div>
	</div>

	{#if error}
		<div class="error-message" role="alert">
			<Icon name="error" size={18} class="error-icon" />
			<span class="error-text">{error}</span>
			<button class="error-dismiss" onclick={dismissError} aria-label="Dismiss error">
				<Icon name="close" size={16} />
			</button>
		</div>
	{/if}

	<!-- Mobile Tab Bar -->
	<div class="mobile-tab-bar">
		<button
			class="mobile-tab"
			class:active={activeTab === 'write'}
			onclick={() => handleTabChange('write')}
			aria-pressed={activeTab === 'write'}
		>
			Write
		</button>
		<button
			class="mobile-tab"
			class:active={activeTab === 'preview'}
			onclick={() => handleTabChange('preview')}
			aria-pressed={activeTab === 'preview'}
		>
			Preview
		</button>
	</div>

	<div class="editor-wrapper" class:split={showPreview}>
		<div class="editor-pane" class:mobile-hidden={activeTab === 'preview'}>
			<div class="panel-label">Markdown</div>
			<div class="editor-textarea-wrapper">
				<textarea
					class="editor-textarea"
					bind:value={content}
					bind:this={textareaEl}
					onfocus={handleFocus}
					oninput={autoResize}
					onkeydown={handleKeydown}
					onpaste={handlePaste}
					disabled={isSubmitting}
				></textarea>
				{#if !content}
					<div class="editor-placeholder" aria-hidden="true">
						<span class="placeholder-muted">Paste your markdown here.</span>
					</div>
				{/if}
			</div>
		</div>

		<!-- Visual transformation arrow (desktop only) -->
		{#if showPreview}
			<div class="transform-arrow" aria-hidden="true">→</div>
		{/if}

		{#if showPreview}
			<div class="preview-pane" class:mobile-hidden={activeTab === 'write'}>
				<div class="panel-label">Preview</div>
				<div class="preview-content-wrapper">
					<div class="preview-content markdown-body" bind:this={previewEl}>
						{#if !content.trim()}
							<p class="preview-placeholder">Preview will appear here...</p>
						{:else if isLargeDoc}
							<div class="large-doc-warning">
								<p class="text-muted">
									Large document detected ({(stats.bytes / 1024).toFixed(1)}KB)
								</p>
								<p class="text-muted text-sm">Preview updates are delayed to improve performance. Create the link to see the full rendered version.</p>
								{#if debouncedContent.trim()}
									{@html renderedHtml}
								{/if}
							</div>
						{:else}
							{@html renderedHtml}
						{/if}
					</div>
				</div>
			</div>
		{/if}
	</div>

	{#if showingExample}
		<p class="example-hint text-muted text-xs">Example — click to write your own</p>
	{/if}

	<div class="editor-actions">
		<div class="editor-actions-left">
			<input
				type="file"
				accept=".md,.txt,.markdown,text/plain,text/markdown"
				bind:this={fileInput}
				onchange={handleFileChange}
				class="sr-only"
			/>
			<button
				class="btn btn-ghost preview-toggle"
				class:active={showPreview}
				onclick={() => (showPreview = !showPreview)}
				aria-pressed={showPreview}
			>
				<Icon name="eye" size={16} />
				{showPreview ? 'Hide Preview' : 'Show Preview'}
			</button>
			<button class="btn btn-secondary" onclick={handleFileImport} disabled={isSubmitting}>
				<Icon name="upload" size={16} />
				Import File
			</button>
			{#if hasDraft && content.trim()}
				<button class="btn btn-ghost text-sm" onclick={clearDraft}>Clear draft</button>
			{/if}
		</div>
		<div class="editor-actions-right">
			{#if content.trim() && !showingExample}
				<span class="text-muted text-sm mono stats">
					{stats.words.toLocaleString()} words
					<span class="stats-separator">·</span>
					{stats.chars.toLocaleString()} chars
				</span>
			{/if}
			<button
				class="btn btn-primary cta-button"
				onclick={handleSubmit}
				disabled={isSubmitting || !content.trim()}
			>
				{#if isSubmitting}
					<Icon name="spinner" size={16} class="spinner" />
					Creating...
				{:else}
					Create Link
				{/if}
			</button>
		</div>
	</div>

	{#if lastSaved}
		<p class="draft-status text-muted text-xs">
			Draft saved {lastSaved.toLocaleTimeString()}
		</p>
	{/if}

	<!-- CLI Section -->
	<div class="cli-section">
		<div class="cli-divider">
			<span class="cli-divider-text">— or use it from the terminal —</span>
		</div>
		<div class="cli-examples">
			<div class="example-item">
				<div class="example-header">
					<p class="example-label text-muted text-sm">Read locally:</p>
					<button
						class="btn btn-ghost btn-sm copy-cli-btn"
						onclick={() => copyCliCommand('mdless README.md', 'read')}
						aria-label="Copy command"
					>
						{#if copiedCli === 'read'}
							<Icon name="check" size={14} />
							Copied
						{:else}
							<Icon name="copy" size={14} />
							Copy
						{/if}
					</button>
				</div>
				<pre class="cli-code"><code>mdless README.md</code></pre>
			</div>
			<div class="example-item">
				<div class="example-header">
					<p class="example-label text-muted text-sm">Create a public link:</p>
					<button
						class="btn btn-ghost btn-sm copy-cli-btn"
						onclick={() => copyCliCommand('mdless share README.md', 'share')}
						aria-label="Copy command"
					>
						{#if copiedCli === 'share'}
							<Icon name="check" size={14} />
							Copied
						{:else}
							<Icon name="copy" size={14} />
							Copy
						{/if}
					</button>
				</div>
				<pre class="cli-code"><code>mdless share README.md</code></pre>
			</div>
		</div>
	</div>

	<!-- Footer -->
	<footer class="site-footer">
		<div class="footer-links">
			<a href="/terms">Terms</a>
			<span class="footer-sep">·</span>
			<a href="/privacy">Privacy</a>
		</div>
	</footer>

</div>

<style>
	.editor-container {
		max-width: var(--max-w-editor);
		margin: 0 auto;
	}

	.editor-container.split-mode {
		max-width: 1400px;
	}

	.editor-header {
		margin-bottom: var(--space-6);
	}

	.editor-header-content {
		text-align: center;
	}

	.editor-title {
		font-size: clamp(2rem, 1.5rem + 2vw, 3rem);
		font-weight: 700;
		letter-spacing: -0.03em;
		margin-bottom: var(--space-2);
	}

	.preview-toggle {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.preview-toggle.active {
		color: var(--accent);
	}

	.editor-wrapper {
		margin-bottom: var(--space-4);
	}

	.editor-wrapper.split {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		gap: var(--space-6);
		align-items: stretch;
		height: clamp(400px, 70vh, 800px);
	}

	.transform-arrow {
		font-size: var(--text-2xl);
		color: var(--text-tertiary);
		opacity: 0.5;
		display: none;
	}

	.editor-wrapper.split .transform-arrow {
		display: block;
		align-self: center;
	}

	.mobile-tab-bar {
		display: none;
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		padding: var(--space-1);
		margin-bottom: var(--space-4);
		gap: var(--space-2);
	}

	.mobile-tab {
		flex: 1;
		padding: var(--space-3) var(--space-4);
		background: transparent;
		border: none;
		border-radius: var(--radius-sm);
		font-family: var(--font-sans);
		font-size: var(--text-sm);
		font-weight: 500;
		color: var(--text-secondary);
		cursor: pointer;
		transition: all var(--transition-fast);
	}

	.mobile-tab.active {
		background: var(--accent);
		color: var(--accent-text);
		font-weight: 600;
	}

	.editor-wrapper.split .editor-pane {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.editor-wrapper.split .editor-textarea-wrapper {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow: hidden;
	}

	.editor-wrapper.split .editor-textarea {
		flex: 1;
		min-height: 0;
		overflow: auto;
	}

	.editor-wrapper.split .preview-pane {
		min-height: 0;
	}

	.editor-wrapper.split .preview-content-wrapper {
		max-height: 100%;
	}

	.panel-label {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-tertiary);
		margin-bottom: var(--space-2);
	}

	.example-hint {
		margin-top: var(--space-2);
		margin-bottom: var(--space-2);
		text-align: center;
		font-style: italic;
	}

	.editor-textarea-wrapper {
		position: relative;
		background: var(--bg-surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		transition: border-color var(--transition-fast);
	}

	.editor-textarea-wrapper:focus-within {
		border-color: var(--border-focus);
	}

	.editor-placeholder {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		padding: var(--space-4);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		line-height: var(--leading-relaxed);
		pointer-events: none;
		user-select: none;
	}

	.placeholder-muted {
		color: var(--text-tertiary);
		opacity: 0.7;
	}

	.editor-textarea {
		display: block;
		width: 100%;
		min-height: 200px;
		padding: var(--space-4);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		line-height: var(--leading-relaxed);
		color: var(--text-primary);
		background: transparent;
		border: none;
		border-radius: var(--radius-md);
		resize: none;
		position: relative;
		z-index: 1;
		overflow: hidden;
	}

	.editor-textarea:focus {
		outline: none;
	}

	.editor-textarea:disabled {
		opacity: 0.7;
		cursor: not-allowed;
	}

	.preview-pane {
		display: flex;
		flex-direction: column;
	}

	.preview-content-wrapper {
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		overflow: auto;
		flex: 1;
	}

	.preview-content {
		padding: var(--space-4);
	}

	.preview-placeholder {
		color: var(--text-tertiary);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-style: italic;
	}

	.large-doc-warning {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
		background: rgba(254, 128, 25, 0.1);
		border: 1px solid rgba(254, 128, 25, 0.3);
		border-radius: var(--radius-md);
		margin-bottom: var(--space-4);
	}

	.large-doc-warning p {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
	}

	.editor-actions {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	.editor-actions-left,
	.editor-actions-right {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.stats {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.stats-separator {
		color: var(--text-tertiary);
	}

	.cta-button {
		padding: var(--space-3) var(--space-5);
		font-weight: 600;
	}

	.error-message {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		background: rgba(251, 73, 52, 0.1);
		border: 1px solid var(--error);
		border-radius: var(--radius-md);
		padding: var(--space-3) var(--space-4);
		margin-bottom: var(--space-4);
		color: var(--error);
	}

	:global(.error-icon) {
		flex-shrink: 0;
	}

	.error-text {
		flex: 1;
	}

	.error-dismiss {
		flex-shrink: 0;
		background: none;
		border: none;
		color: var(--error);
		cursor: pointer;
		padding: var(--space-1);
		border-radius: var(--radius-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		transition: background var(--transition-fast);
	}

	.error-dismiss:hover {
		background: rgba(251, 73, 52, 0.2);
	}

	.draft-status {
		margin-top: var(--space-2);
		text-align: right;
	}

	/* CLI Section */
	.cli-section {
		margin-top: var(--space-8);
		padding-top: var(--space-6);
		border-top: none;
	}

	.cli-divider {
		text-align: center;
		margin-bottom: var(--space-4);
	}

	.cli-divider-text {
		color: var(--text-tertiary);
		font-size: var(--text-sm);
		letter-spacing: 0.02em;
	}

	.cli-examples {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}

	.example-item {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.example-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-3);
	}

	.example-label {
		font-weight: 500;
		flex: 1;
	}

	.copy-cli-btn {
		flex-shrink: 0;
	}

	.cli-code {
		font-size: var(--text-xs);
		overflow-x: auto;
		margin: 0;
	}

	/* Spinner animation */
	:global(.spinner) {
		animation: spin 1s linear infinite;
	}

	@keyframes spin {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	@media (max-width: 900px) {
		.editor-wrapper.split {
			grid-template-columns: 1fr;
			height: auto;
		}

		.transform-arrow {
			display: none !important;
		}
	}

	@media (max-width: 767px) {
		.mobile-tab-bar {
			display: flex;
		}

		.preview-toggle {
			display: none !important;
		}

		.editor-wrapper.split {
			grid-template-columns: 1fr;
		}

		.mobile-hidden {
			display: none !important;
		}
	}

	@media (max-width: 640px) {
		.editor-header {
			flex-direction: column;
			align-items: stretch;
		}

		.editor-header-content {
			text-align: center;
		}

		.preview-pane {
			min-height: 300px;
		}

		.editor-actions {
			flex-direction: column;
			align-items: stretch;
		}

		.editor-actions-left,
		.editor-actions-right {
			justify-content: space-between;
		}

		.stats {
			display: none;
		}
	}

	/* Footer */
	.site-footer {
		margin-top: var(--space-12);
		padding: var(--space-6) 0;
		border-top: 1px solid var(--border);
		text-align: center;
	}

	.footer-links {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
		color: var(--text-tertiary);
	}

	.footer-links a {
		color: var(--text-secondary);
		text-decoration: none;
		transition: color var(--transition-fast);
	}

	.footer-links a:hover {
		color: var(--text-primary);
	}

	.footer-sep {
		color: var(--text-tertiary);
	}
</style>
