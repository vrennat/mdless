<script lang="ts">
	import '../app.css';
	import Toast from '$lib/components/Toast.svelte';
	import KeyboardShortcuts from '$lib/components/KeyboardShortcuts.svelte';
	import ReadingProgress from '$lib/components/ReadingProgress.svelte';
	import { focusMode, documentContext, tocVisible, type DocumentContext } from '$lib/stores/ui';
	import { toasts } from '$lib/stores/toast';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';

	let { data, children } = $props();

	let isHomepage = $derived($page.url.pathname === '/');
	let isWorkspace = $derived($page.url.pathname === '/workspace');
	let account = $derived(data.account);

	let theme = $state<'dark' | 'light'>('dark');
	let showShortcuts = $state(false);
	let headerVisible = $state(false);
	let lastScrollY = $state(0);
	let scrollDirection = $state<'up' | 'down'>('up');
	let isFocusMode = $state(false);
	let docCtx = $state<DocumentContext | null>(null);
	let copied = $state(false);
	let isTocVisible = $state(false);

	// Subscribe to stores
	focusMode.subscribe((value) => {
		isFocusMode = value;
	});

	documentContext.subscribe((value) => {
		docCtx = value;
	});

	tocVisible.subscribe((value) => {
		isTocVisible = value;
	});

	// Document actions
	async function copyMarkdown() {
		if (!docCtx) return;
		try {
			await navigator.clipboard.writeText(docCtx.content);
			copied = true;
			toasts.success('Copied to clipboard');
			setTimeout(() => (copied = false), 2000);
		} catch {
			toasts.error('Failed to copy');
		}
	}

	function downloadRaw() {
		if (!docCtx) return;
		const blob = new Blob([docCtx.content], { type: 'text/markdown' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `${docCtx.slug}.md`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
		toasts.success('Downloaded');
	}

	// Detect system color scheme preference
	function getSystemTheme(): 'dark' | 'light' {
		if (typeof window !== 'undefined') {
			return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
		}
		return 'dark';
	}

	function handleMouseMove(event: MouseEvent) {
		// Show header when mouse in top 60px
		if (event.clientY < 60) {
			headerVisible = true;
		} else if (scrollDirection === 'down') {
			// Hide when mouse leaves AND scrolling down
			headerVisible = false;
		}
	}

	function handleScroll() {
		const currentScrollY = window.scrollY;

		// Only hide header if page is actually scrollable (content taller than viewport)
		const isScrollable = document.documentElement.scrollHeight > window.innerHeight + 100;

		if (currentScrollY > lastScrollY) {
			// Scrolling down
			scrollDirection = 'down';
			if (isScrollable) {
				headerVisible = false;
			}
		} else if (currentScrollY < lastScrollY) {
			// Scrolling up
			scrollDirection = 'up';
			headerVisible = true;
		}

		lastScrollY = currentScrollY;
	}

	async function handleLogout(): Promise<void> {
		try {
			const response = await fetch('/api/auth/logout', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
			});
			if (!response.ok) throw new Error('Sign out failed');
			await invalidateAll();
			await goto('/');
		} catch (cause) {
			toasts.error(cause instanceof Error ? cause.message : 'Sign out failed');
		}
	}

	function toggleTheme() {
		theme = theme === 'dark' ? 'light' : 'dark';
		if (typeof document !== 'undefined') {
			document.documentElement.setAttribute('data-theme', theme);
			localStorage.setItem('mdless-theme', theme);
		}
	}

	async function createPasteFromClipboard() {
		try {
			const text = await navigator.clipboard.readText();
			if (!text.trim()) {
				toasts.error('Clipboard is empty');
				return;
			}

			const response = await fetch('/api/link', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ content: text })
			});

			if (!response.ok) {
				const data = (await response.json()) as { message?: string };
				throw new Error(data.message || 'Failed to create paste');
			}

			const data = (await response.json()) as { slug: string };
			toasts.success('Paste created from clipboard!');
			goto(`/${data.slug}`);
		} catch (e) {
			if (e instanceof Error && e.name === 'NotAllowedError') {
				toasts.error('Clipboard access denied');
			} else {
				toasts.error(e instanceof Error ? e.message : 'Failed to create paste');
			}
		}
	}

	function handleGlobalKeydown(event: KeyboardEvent) {
		// Skip if typing in input
		if (isTyping(event)) return;

		// '?' to show keyboard shortcuts
		if (event.key === '?') {
			event.preventDefault();
			showShortcuts = true;
			return;
		}

		// Public-paste shortcuts do not apply inside the file workspace.
		if (!isWorkspace && event.shiftKey && event.key === 'N') {
			event.preventDefault();
			goto('/?new');
			return;
		}

		if (!isWorkspace && event.shiftKey && event.key === 'V') {
			event.preventDefault();
			createPasteFromClipboard();
			return;
		}
	}

	function isTyping(event: KeyboardEvent): boolean {
		const target = event.target as HTMLElement;
		return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
	}

	$effect(() => {
		if (typeof window !== 'undefined') {
			// Check for saved preference, fall back to system preference
			const saved = localStorage.getItem('mdless-theme') as 'dark' | 'light' | null;
			if (saved) {
				theme = saved;
			} else {
				// Use system color scheme preference
				theme = getSystemTheme();
			}
			document.documentElement.setAttribute('data-theme', theme);

			// Listen for system theme changes (when no saved preference)
			const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
			const handleSystemThemeChange = (e: MediaQueryListEvent) => {
				// Only auto-switch if user hasn't set a preference
				if (!localStorage.getItem('mdless-theme')) {
					theme = e.matches ? 'dark' : 'light';
					document.documentElement.setAttribute('data-theme', theme);
				}
			};
			mediaQuery.addEventListener('change', handleSystemThemeChange);

			// Show header on initial load, then fade after 2s (only if page is scrollable)
			headerVisible = true;
			const timeout = setTimeout(() => {
				const isScrollable = document.documentElement.scrollHeight > window.innerHeight + 100;
				if (isScrollable && (scrollDirection === 'down' || window.scrollY > 0)) {
					headerVisible = false;
				}
			}, 2000);

			// Add scroll listener
			window.addEventListener('scroll', handleScroll, { passive: true });

			return () => {
				clearTimeout(timeout);
				window.removeEventListener('scroll', handleScroll);
				mediaQuery.removeEventListener('change', handleSystemThemeChange);
			};
		}
	});
</script>

<svelte:window onkeydown={handleGlobalKeydown} onmousemove={handleMouseMove} />

<svelte:head>
	<link rel="canonical" href="https://mdless.net{$page.url.pathname}" />
	<meta property="og:site_name" content="mdless" />
</svelte:head>

<header class="header" class:visible={(headerVisible || isWorkspace) && !isFocusMode} class:focus-hidden={isFocusMode} class:toc-visible={isTocVisible}>
	<!-- Left: Logo -->
	<a href="/" class="logo">mdless</a>

	<!-- Right: Actions -->
	<div class="header-actions">
		{#if docCtx && docCtx.title}
			<a href="/?new" class="btn btn-icon btn-ghost" aria-label="Create new link" title="New link">
				<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
			</a>
			<button
				class="btn btn-icon btn-ghost"
				onclick={copyMarkdown}
				aria-label="Copy markdown"
				title="Copy"
			>
				{#if copied}
					<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<polyline points="20 6 9 17 4 12"></polyline>
					</svg>
				{:else}
					<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect>
						<path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>
					</svg>
				{/if}
			</button>
			<button
				class="btn btn-icon btn-ghost"
				onclick={downloadRaw}
				aria-label="Download markdown"
				title="Download"
			>
				<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
					<polyline points="7 10 12 15 17 10"></polyline>
					<line x1="12" y1="15" x2="12" y2="3"></line>
				</svg>
			</button>
			<a
				href="/raw/{docCtx.slug}"
				class="btn btn-icon btn-ghost"
				target="_blank"
				aria-label="View raw markdown"
				title="Raw"
			>
				<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
					<polyline points="15 3 21 3 21 9"></polyline>
					<line x1="10" y1="14" x2="21" y2="3"></line>
				</svg>
			</a>
		{:else if !isHomepage && !isWorkspace}
			<a href="/?new" class="btn btn-icon btn-ghost" aria-label="Create new link" title="New link">
				<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
			</a>
		{/if}
		{#if account}
			<a href="/workspace" class="btn btn-ghost" aria-current={isWorkspace ? 'page' : undefined}>Workspace</a>
			<a href="/settings/passkeys" class="btn btn-ghost">Passkeys</a>
			<button class="btn btn-ghost" onclick={handleLogout}>Sign out</button>
		{:else}
			<a href="/workspace" class="btn btn-ghost">Workspace</a>
			<a href="/login" class="btn btn-ghost">Sign in</a>
		{/if}
		<button
			class="btn btn-icon btn-ghost"
			onclick={toggleTheme}
			aria-label="Toggle theme"
			title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
		>
			{#if theme === 'dark'}
				<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<circle cx="12" cy="12" r="5"></circle>
					<line x1="12" y1="1" x2="12" y2="3"></line>
					<line x1="12" y1="21" x2="12" y2="23"></line>
					<line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
					<line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
					<line x1="1" y1="12" x2="3" y2="12"></line>
					<line x1="21" y1="12" x2="23" y2="12"></line>
					<line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
					<line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
				</svg>
			{:else}
				<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
				</svg>
			{/if}
		</button>
		<button
			class="btn btn-icon btn-ghost"
			onclick={() => (showShortcuts = true)}
			aria-label="Keyboard shortcuts"
			title="Keyboard shortcuts (?)"
		>
			<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<circle cx="12" cy="12" r="10"></circle>
				<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
				<path d="M12 17h.01"></path>
			</svg>
		</button>
	</div>
</header>

<main class="main" class:workspace-shell={isWorkspace}>
	{@render children()}
</main>

{#if !isFocusMode}
	<ReadingProgress />
{/if}
<Toast />
<KeyboardShortcuts bind:open={showShortcuts} context={isWorkspace ? 'workspace' : 'public'} />
