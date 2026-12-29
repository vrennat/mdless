<script lang="ts">
	import { onMount } from 'svelte';

	let progress = $state(0);
	let isScrollable = $state(false);

	function updateProgress() {
		const windowHeight = window.innerHeight;
		const documentHeight = document.documentElement.scrollHeight;
		const scrollTop = window.scrollY;
		const scrollableHeight = documentHeight - windowHeight;

		// Only show progress bar if page is scrollable (with small threshold)
		isScrollable = scrollableHeight > 50;

		if (scrollableHeight > 0) {
			progress = (scrollTop / scrollableHeight) * 100;
		} else {
			progress = 0;
		}
	}

	onMount(() => {
		updateProgress();
		window.addEventListener('scroll', updateProgress, { passive: true });
		window.addEventListener('resize', updateProgress, { passive: true });

		return () => {
			window.removeEventListener('scroll', updateProgress);
			window.removeEventListener('resize', updateProgress);
		};
	});
</script>

{#if isScrollable}
	<div class="reading-progress-bar" style="width: {progress}%"></div>
{/if}

<style>
	.reading-progress-bar {
		position: fixed;
		top: 0;
		left: 0;
		height: 2px;
		background: var(--accent);
		z-index: 200;
		transition: width 100ms ease-out;
	}
</style>
