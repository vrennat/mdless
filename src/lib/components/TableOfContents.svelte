<script lang="ts">
	import { onMount } from 'svelte';

	interface TocItem {
		id: string;
		text: string;
		level: number;
	}

	let { containerSelector = '.markdown-body', visible = $bindable(true) } = $props();

	let items = $state<TocItem[]>([]);
	let activeId = $state<string | null>(null);
	let mounted = $state(false);

	function extractHeadings(): TocItem[] {
		const container = document.querySelector(containerSelector);
		if (!container) return [];

		const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
		const result: TocItem[] = [];

		headings.forEach((heading, index) => {
			const text = heading.textContent?.trim() || '';
			if (!text) return;

			let id = heading.id;
			if (!id) {
				id = `heading-${index}-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`;
				heading.id = id;
			}

			const level = parseInt(heading.tagName[1]);
			result.push({ id, text, level });
		});

		return result;
	}

	function handleScroll() {
		const headings = items.map((item) => document.getElementById(item.id)).filter(Boolean);
		if (headings.length === 0) return;

		const atBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 50;
		if (atBottom) {
			activeId = headings[headings.length - 1]?.id || null;
			return;
		}

		const scrollPosition = window.scrollY + 120;

		for (let i = headings.length - 1; i >= 0; i--) {
			const heading = headings[i];
			if (heading && heading.offsetTop <= scrollPosition) {
				activeId = heading.id;
				return;
			}
		}

		activeId = headings[0]?.id || null;
	}

	function scrollToHeading(id: string) {
		const element = document.getElementById(id);
		if (element) {
			const offset = 80;
			const top = element.offsetTop - offset;
			window.scrollTo({ top, behavior: 'smooth' });
			activeId = id;
		}
	}

	onMount(() => {
		// Mark as mounted after a frame to allow initial render without transitions
		requestAnimationFrame(() => {
			mounted = true;
		});

		// Extract headings after DOM is ready
		setTimeout(() => {
			items = extractHeadings();
			handleScroll();
		}, 100);

		window.addEventListener('scroll', handleScroll, { passive: true });

		return () => {
			window.removeEventListener('scroll', handleScroll);
		};
	});

	// Persist visibility
	$effect(() => {
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem('mdless-toc-visible', visible.toString());
		}
	});
</script>

{#if items.length > 2}
	<aside class="toc" class:hidden={!visible} class:mounted aria-label="Table of contents" aria-hidden={!visible}>
		<nav class="toc-nav">
			{#each items as item}
				<button
					class="toc-link"
					class:active={activeId === item.id}
					class:indent-1={item.level === 2}
					class:indent-2={item.level >= 3}
					onclick={() => scrollToHeading(item.id)}
					tabindex={visible ? 0 : -1}
				>
					{item.text}
				</button>
			{/each}
		</nav>
	</aside>
{/if}

<style>
	.toc {
		position: sticky;
		top: 80px;
		max-height: calc(100vh - 100px);
		overflow-y: auto;
		padding-left: var(--space-4);
		border-left: 1px solid var(--border);
		opacity: 1;
		transform: translateX(0);
	}

	/* Only animate after initial mount to prevent jitter */
	.toc.mounted {
		transition: opacity 200ms ease-out, transform 200ms ease-out;
	}

	.toc.hidden {
		opacity: 0;
		transform: translateX(20px);
		pointer-events: none;
	}

	.toc-nav {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.toc-link {
		display: block;
		width: 100%;
		padding: var(--space-1) 0;
		font-size: var(--text-sm);
		color: var(--text-secondary);
		background: none;
		border: none;
		text-align: left;
		cursor: pointer;
		transition: color var(--transition-fast);
		line-height: 1.4;
	}

	.toc-link:hover {
		color: var(--text-primary);
	}

	.toc-link.active {
		color: var(--accent);
	}

	.toc-link.indent-1 {
		padding-left: var(--space-3);
	}

	.toc-link.indent-2 {
		padding-left: var(--space-5);
		font-size: var(--text-xs);
	}

	/* Hide scrollbar but keep functionality */
	.toc::-webkit-scrollbar {
		width: 0;
	}
</style>
