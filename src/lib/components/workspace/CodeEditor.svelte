<script lang="ts">
	import { onMount } from 'svelte';
	import { EditorView, keymap, highlightSpecialChars, drawSelection, rectangularSelection, crosshairCursor } from '@codemirror/view';
	import { EditorState, Compartment, Transaction } from '@codemirror/state';
	import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
	import { markdown } from '@codemirror/lang-markdown';
	import { GFM } from '@lezer/markdown';
	import { livePreview } from '$lib/workspace/livePreview';

	let { content = '', onChange, onReady }: {
		content?: string;
		onChange?: (value: string) => void;
		onReady?: (view: EditorView) => void;
	} = $props();

	let container = $state<HTMLDivElement | undefined>();
	let view: EditorView | undefined;
	// Tracks the last content emitted by the editor to distinguish editor-originated changes from prop changes
	let lastEditorContent: string | undefined;

	const themeComp = new Compartment();

	function getTheme() {
		const isDark =
			typeof document !== 'undefined' &&
			document.documentElement.getAttribute('data-theme') === 'dark';

		return EditorView.theme(
			{
				'&': {
					backgroundColor: 'var(--bg-primary)',
					color: 'var(--text-primary)',
					fontFamily: 'var(--font-sans)',
					fontSize: '16px',
					lineHeight: 'var(--leading-relaxed)',
					height: '100%',
					letterSpacing: '0',
				},
				'&.cm-focused': {
					outline: 'none',
				},
				'.cm-content': {
					width: '100%',
					maxWidth: '900px',
					margin: '0 auto',
					padding: 'var(--space-8) var(--space-12)',
					caretColor: 'var(--accent)',
				},
				'.cm-line': {
					padding: '0',
				},
				'.cm-selectionBackground': {
					backgroundColor: 'var(--bg-elevated) !important',
				},
				'.cm-cursor': {
					borderLeftColor: 'var(--accent)',
				},
				'.cm-gutters': {
					backgroundColor: 'var(--bg-surface)',
					color: 'var(--text-tertiary)',
					borderRight: '1px solid var(--border)',
				},
			},
			{ dark: isDark },
		);
	}

	onMount(() => {
		const state = EditorState.create({
			doc: content,
			extensions: [
				highlightSpecialChars(),
				drawSelection(),
				rectangularSelection(),
				crosshairCursor(),
				history(),
				markdown({ extensions: GFM }),
				livePreview,
				keymap.of([...defaultKeymap, ...historyKeymap]),
				EditorView.lineWrapping,
				themeComp.of(getTheme()),
				EditorView.updateListener.of((update) => {
					if (update.docChanged) {
						lastEditorContent = update.state.doc.toString();
						onChange?.(lastEditorContent);
					}
				}),
			],
		});

		lastEditorContent = content;

		view = new EditorView({
			state,
			parent: container,
		});

		onReady?.(view);

		const themeObserver = new MutationObserver(() => {
			view?.dispatch({ effects: themeComp.reconfigure(getTheme()) });
		});
		themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme'],
		});

		return () => {
			themeObserver.disconnect();
			view?.destroy();
			view = undefined;
		};
	});

	$effect(() => {
		if (!view) return;
		const current = view.state.doc.toString();
		// Only replace from external prop when content changed outside the editor
		if (current !== content && lastEditorContent !== content) {
			lastEditorContent = content;
			view.dispatch({
				changes: {
					from: 0,
					to: current.length,
					insert: content,
				},
				annotations: Transaction.addToHistory.of(false),
			});
		}
	});
</script>

<div
	bind:this={container}
	role="textbox"
	aria-label="Markdown editor"
	aria-multiline="true"
	class="code-editor"
></div>

<style>
	.code-editor {
		height: 100%;
		width: 100%;
		overflow: hidden;
	}
	.code-editor :global(.cm-editor) {
		height: 100%;
	}
	.code-editor :global(.cm-scroller) {
		overflow: auto;
	}
	.code-editor :global(.cm-widgetBuffer:has(+ .cm-md-hidden-syntax)),
	.code-editor :global(.cm-md-hidden-syntax + .cm-widgetBuffer),
	.code-editor :global(.cm-md-hidden-syntax) {
		display: none;
	}
	.code-editor :global(.cm-md-heading) {
		font-weight: 650;
		line-height: 1.25;
		padding-top: 0.55em;
		padding-bottom: 0.2em;
	}
	.code-editor :global(.cm-md-heading-1) { font-size: 2em; }
	.code-editor :global(.cm-md-heading-2) { font-size: 1.6em; }
	.code-editor :global(.cm-md-heading-3) { font-size: 1.35em; }
	.code-editor :global(.cm-md-heading-4) { font-size: 1.15em; }
	.code-editor :global(.cm-md-heading-5),
	.code-editor :global(.cm-md-heading-6) { font-size: 1em; }
	.code-editor :global(.cm-md-strong) { font-weight: 700; }
	.code-editor :global(.cm-md-emphasis) { font-style: italic; }
	.code-editor :global(.cm-md-strikethrough) { text-decoration: line-through; }
	.code-editor :global(.cm-md-inline-code) {
		font-family: var(--font-mono);
		font-size: 0.9em;
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		padding: 0.08em 0.28em;
	}
	.code-editor :global(.cm-md-link) {
		color: var(--link);
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.code-editor :global(.cm-md-blockquote) {
		border-left: 3px solid var(--accent);
		color: var(--text-secondary);
		padding-left: var(--space-3) !important;
	}
	.code-editor :global(.cm-md-code-block) {
		font-family: var(--font-mono);
		font-size: 0.9em;
		background: var(--bg-elevated);
		padding-inline: var(--space-3) !important;
	}
	.code-editor :global(.cm-md-list-marker),
	.code-editor :global(.cm-md-task-marker) {
		display: inline-block;
		color: var(--text-secondary);
		min-width: 1.5em;
		user-select: none;
	}
	.code-editor :global(.cm-md-task-marker.checked) { color: var(--accent); }
	.code-editor :global(.cm-md-horizontal-rule) {
		display: block;
		height: 1px;
		background: var(--border);
		margin: 0.8em 0;
	}
	@media (max-width: 768px) {
		.code-editor :global(.cm-content) {
			padding: var(--space-5) var(--space-4);
		}
	}
</style>
