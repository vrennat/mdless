<script lang="ts">
	import { focusMode, documentContext, tocVisible } from '$lib/stores/ui';
	import TableOfContents from '$lib/components/TableOfContents.svelte';
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { renderMarkdown, highlightCodeBlocks } from '$lib/markdown';
	import Icon from '$lib/components/Icon.svelte';

	let { data } = $props();

	// Initialize TOC state from localStorage synchronously to prevent layout shift
	const initialTocState = browser ? localStorage.getItem('mdless-toc-visible') === 'true' : false;

	// If server didn't render (large doc), render on client
	let clientRenderedHtml = $state('');
	let isRendering = $state(false);

	// Use pre-rendered HTML from server if available, otherwise client-rendered
	let renderedHtml = $derived(data.renderedHtml || clientRenderedHtml);
	let needsClientRender = $derived(!data.renderedHtml);

	let mermaidInitialized = $state(false);
	let tocOpen = $state(initialTocState);
	let isFocusMode = $state(false);

	// Use server-extracted title (available to crawlers via SSR), fall back to client extraction
	let title = $derived.by(() => {
		if (data.title) return data.title;
		const match = data.content.match(/^#\s+(.+)$/m);
		return match ? match[1].trim() : null;
	});

	// Set document context for unified header
	$effect(() => {
		documentContext.set({
			title,
			slug: data.slug,
			content: data.content,
			sizeBytes: data.sizeBytes,
			createdAt: data.createdAt,
			isPrivate: data.isPrivate
		});
	});

	// Sync with focus mode store
	const unsubscribe = focusMode.subscribe((value) => {
		isFocusMode = value;
	});

	// Sync TOC state with store
	$effect(() => {
		tocVisible.set(tocOpen);
	});

	onDestroy(() => {
		// Reset stores when leaving page
		focusMode.set(false);
		documentContext.set(null);
		tocVisible.set(false);
		unsubscribe();
	});

	let currentParagraphIndex = $state(0);

	// Use rendered HTML directly (keep h1 in the document)
	let displayHtml = $derived(renderedHtml);

	function handleKeydown(event: KeyboardEvent) {
		// Ignore if typing in input
		const target = event.target as HTMLElement;
		if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

		switch (event.key.toLowerCase()) {
			case '[':
				event.preventDefault();
				tocOpen = !tocOpen;
				break;
			case 'f':
				event.preventDefault();
				focusMode.update((v) => !v);
				break;
			case 'j':
				event.preventDefault();
				navigateParagraph('next');
				break;
			case 'k':
				event.preventDefault();
				navigateParagraph('prev');
				break;
			case 'escape':
				focusMode.set(false);
				break;
		}
	}

	function navigateParagraph(direction: 'next' | 'prev') {
		const paragraphs = Array.from(document.querySelectorAll('.viewer-content p'));
		if (paragraphs.length === 0) return;

		if (direction === 'next') {
			currentParagraphIndex = Math.min(currentParagraphIndex + 1, paragraphs.length - 1);
		} else {
			currentParagraphIndex = Math.max(currentParagraphIndex - 1, 0);
		}

		const targetParagraph = paragraphs[currentParagraphIndex] as HTMLElement;
		if (targetParagraph) {
			targetParagraph.scrollIntoView({ behavior: 'smooth', block: 'center' });
			// Highlight briefly
			targetParagraph.style.transition = 'background 300ms ease-out';
			targetParagraph.style.background = 'rgba(254, 128, 25, 0.15)';
			setTimeout(() => {
				targetParagraph.style.background = '';
			}, 500);
		}
	}

	onMount(async () => {
		// If server didn't render (large document), render on client
		if (needsClientRender) {
			isRendering = true;
			try {
				// Use requestIdleCallback to avoid blocking the main thread
				if ('requestIdleCallback' in window) {
					window.requestIdleCallback(
						() => {
							clientRenderedHtml = renderMarkdown(data.content);
							isRendering = false;
						},
						{ timeout: 2000 }
					);
				} else {
					// Fallback for browsers without requestIdleCallback
					setTimeout(() => {
						clientRenderedHtml = renderMarkdown(data.content);
						isRendering = false;
					}, 0);
				}
			} catch (e) {
				console.error('Client-side markdown rendering failed:', e);
				isRendering = false;
			}
		}

		// Wait a tick for rendering to complete before initializing mermaid/math
		await new Promise((resolve) => setTimeout(resolve, 100));

		// Initialize mermaid if there are mermaid diagrams
		const mermaidDivs = document.querySelectorAll<HTMLElement>('.mermaid');
		if (mermaidDivs.length > 0 && !mermaidInitialized) {
			try {
				const mermaid = (await import('mermaid')).default;
				mermaid.initialize({
					startOnLoad: false,
					securityLevel: 'strict', // Prevent XSS in diagrams
					theme: 'dark',
					themeVariables: {
						primaryColor: '#fe8019',
						primaryTextColor: '#fbf1c7',
						primaryBorderColor: '#504945',
						lineColor: '#a89984',
						secondaryColor: '#282828',
						tertiaryColor: '#1d2021'
					}
				});
				await mermaid.run({ nodes: Array.from(mermaidDivs) });
				mermaidInitialized = true;
			} catch (e) {
				console.error('Failed to initialize mermaid:', e);
			}
		}

		// Initialize KaTeX for math
		const mathBlocks = document.querySelectorAll('.math-block, .math-inline');
		if (mathBlocks.length > 0) {
			try {
				const katex = (await import('katex')).default;
				await import('katex/dist/katex.min.css');
				mathBlocks.forEach((el) => {
					const math = el.getAttribute('data-math');
					if (math) {
						const isBlock = el.classList.contains('math-block');
						katex.render(math, el as HTMLElement, {
							displayMode: isBlock,
							throwOnError: false
						});
					}
				});
			} catch (e) {
				console.error('Failed to render math:', e);
			}
		}

		// Always highlight code blocks (server no longer does syntax highlighting)
		const container = document.querySelector('.viewer-content');
		if (container) {
			// Use requestIdleCallback to avoid blocking paint
			if ('requestIdleCallback' in window) {
				window.requestIdleCallback(() => {
					highlightCodeBlocks(container as HTMLElement);
				}, { timeout: 3000 });
			} else {
				setTimeout(() => {
					highlightCodeBlocks(container as HTMLElement);
				}, 100);
			}
		}
	});
</script>

<svelte:head>
	<title>{title || data.slug} - mdless</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta name="description" content={data.description || "View this markdown paste on mdless"} />

	<!-- OpenGraph -->
	<meta property="og:title" content="{title || data.slug} - mdless" />
	<meta property="og:description" content={data.description || "View this markdown paste on mdless"} />
	<meta property="og:type" content="article" />
	<meta property="og:url" content="https://mdless.net/{data.slug}" />
	<meta property="og:image" content="https://mdless.net/og/{data.slug}" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />

	<!-- Twitter Card -->
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="{title || data.slug} - mdless" />
	<meta name="twitter:description" content={data.description || "View this markdown paste on mdless"} />
	<meta name="twitter:image" content="https://mdless.net/og/{data.slug}" />
</svelte:head>

<svelte:window onkeydown={handleKeydown} />

<div class="viewer-container" class:focus-mode={isFocusMode}>
	<div class="viewer-layout" class:toc-hidden={!tocOpen}>
		<div class="viewer-main">
			{#if isRendering}
				<div class="rendering-indicator">
					<Icon name="spinner" size={24} class="spinner" />
					<p class="text-muted">Rendering large document ({(data.sizeBytes / 1024).toFixed(1)}KB)...</p>
					<p class="text-muted text-sm">This may take a moment.</p>
				</div>
			{/if}
			<article class="viewer-content markdown-body" class:rendering={isRendering} aria-label="Shared markdown document">
				{@html displayHtml}
			</article>
			{#if !isRendering && renderedHtml}
				<div class="paste-footer">
					<a href="/report?slug={data.slug}" class="report-link">Report abuse</a>
				</div>
			{/if}
		</div>
		<TableOfContents containerSelector=".viewer-content" bind:visible={tocOpen} />
	</div>
</div>

<style>
	.viewer-container {
		max-width: var(--max-w-editor);
		margin: 0 auto;
		padding: 0 var(--space-4);
	}

	.viewer-layout {
		display: flex;
		gap: var(--space-6);
		align-items: flex-start;
	}

	.viewer-layout.toc-hidden {
		justify-content: center;
	}

	.viewer-main {
		flex: 1;
		min-width: 0;
		max-width: 750px;
	}

	.viewer-content {
		padding: var(--space-4) 0;
	}

	.viewer-content.rendering {
		opacity: 0;
		pointer-events: none;
	}

	.rendering-indicator {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
		padding: var(--space-8) var(--space-4);
		text-align: center;
	}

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

	/* TOC takes fixed width on right */
	.viewer-layout > :global(.toc) {
		flex-shrink: 0;
		width: 220px;
	}

	/* Only animate opacity/transform, not width (width causes layout shift) */
	.viewer-layout > :global(.toc.mounted) {
		transition: opacity 200ms ease-out, transform 200ms ease-out;
	}

	.viewer-layout > :global(.toc.hidden) {
		width: 0;
		padding-left: 0;
		border-left: none;
		overflow: hidden;
	}

	@media (max-width: 900px) {
		.viewer-layout > :global(.toc) {
			display: none;
		}
	}

	@media (max-width: 640px) {
		.viewer-content {
			padding: var(--space-4) var(--space-3);
		}
	}

	.paste-footer {
		padding: var(--space-4) 0;
		border-top: 1px solid var(--border);
		margin-top: var(--space-4);
	}

	.report-link {
		color: var(--text-muted);
		font-size: 0.8rem;
		text-decoration: none;
		opacity: 0.6;
		transition: opacity 150ms;
	}

	.report-link:hover {
		opacity: 1;
		text-decoration: underline;
	}
</style>
