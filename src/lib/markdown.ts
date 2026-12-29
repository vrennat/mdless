// Markdown rendering with markdown-it and plugins
import MarkdownIt from 'markdown-it';
import markdownItFootnote from 'markdown-it-footnote';
import markdownItMark from 'markdown-it-mark';
import markdownItSub from 'markdown-it-sub';
import markdownItSup from 'markdown-it-sup';
import markdownItTaskLists from 'markdown-it-task-lists';
import { createHighlighterCore, type HighlighterCore } from 'shiki';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';

// Maximum content size for complex regex preprocessing (ReDoS protection)
// Content larger than this will skip LLM pattern processing to prevent CPU exhaustion
const MAX_REGEX_CONTENT_SIZE = 100 * 1024; // 100KB
const MAX_MATH_EXPRESSION_SIZE = 10_000;

// HTML escape utility to prevent XSS
function escapeHtml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

// Callout types and their icons/colors
const calloutTypes: Record<string, { icon: string; label: string }> = {
	note: { icon: 'ℹ️', label: 'Note' },
	tip: { icon: '💡', label: 'Tip' },
	warning: { icon: '⚠️', label: 'Warning' },
	caution: { icon: '🔥', label: 'Caution' },
	important: { icon: '❗', label: 'Important' },
	info: { icon: 'ℹ️', label: 'Info' },
	success: { icon: '✅', label: 'Success' },
	danger: { icon: '🚨', label: 'Danger' },
	bug: { icon: '🐛', label: 'Bug' },
	example: { icon: '📝', label: 'Example' },
	quote: { icon: '💬', label: 'Quote' }
};

// Create markdown-it instance with plugins
function createMarkdownRenderer(): MarkdownIt {
	const md = new MarkdownIt({
		html: false, // Disable raw HTML for security
		linkify: true,
		typographer: true,
		breaks: false
	});

	// Limit nesting depth to prevent stack overflow from deeply nested content
	// maxNesting is supported at runtime but missing from @types/markdown-it
	(md.options as Record<string, unknown>).maxNesting = 100;

	// Add plugins
	md.use(markdownItFootnote);
	md.use(markdownItMark);
	md.use(markdownItSub);
	md.use(markdownItSup);
	md.use(markdownItTaskLists, { enabled: true, label: true, labelAfter: true });

	// Custom callout/admonition container for Obsidian-style callouts
	// Matches: > [!NOTE] or > [!WARNING] Title
	// We'll handle this in a custom rule

	return md;
}

// Process Obsidian-style callouts before markdown-it processing
function preprocessCallouts(content: string): string {
	const lines = content.split('\n');
	const result: string[] = [];
	let inCallout = false;
	let calloutType = '';
	let calloutTitle = '';

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];

		// Check for callout start: > [!TYPE] Optional title
		const calloutMatch = line.match(/^>\s*\[!(\w+)\]\s*(.*)$/i);

		if (calloutMatch) {
			const type = calloutMatch[1].toLowerCase();
			const title = calloutMatch[2] || '';

			if (calloutTypes[type]) {
				inCallout = true;
				calloutType = type;
				calloutTitle = title || calloutTypes[type].label;

				result.push(`<div class="callout callout-${type}">`);
				result.push(`<div class="callout-title">${calloutTypes[type].icon} ${escapeHtml(calloutTitle)}</div>`);
				result.push('<div class="callout-content">');
				continue;
			}
		}

		// Check if we're continuing a callout
		if (inCallout) {
			if (line.startsWith('> ') || line === '>') {
				// Continue callout content, strip the > prefix
				result.push(line.replace(/^>\s?/, ''));
			} else if (line.trim() === '') {
				// Empty line might end callout or be part of it
				// Look ahead to see if next line is a callout continuation
				const nextLine = lines[i + 1];
				if (nextLine && (nextLine.startsWith('> ') || nextLine === '>')) {
					result.push('');
				} else {
					// End callout
					result.push('</div></div>');
					result.push('');
					inCallout = false;
				}
			} else {
				// End callout
				result.push('</div></div>');
				result.push(line);
				inCallout = false;
			}
		} else {
			result.push(line);
		}
	}

	// Close any open callout
	if (inCallout) {
		result.push('</div></div>');
	}

	return result.join('\n');
}

// Process LLM-specific output patterns (preprocessing)
function preprocessLLMPatterns(content: string): string {
	// Handle Claude artifacts (simplified - just extract content)
	content = content.replace(
		/<artifact[^>]*>([\s\S]*?)<\/artifact>/gi,
		'$1'
	);

	// Handle tool calls - render as code blocks
	content = content.replace(
		/<tool_call>([\s\S]*?)<\/tool_call>/gi,
		'```xml\n$1\n```'
	);

	// Strip generic wrapper tags like <response>, <answer>
	content = content.replace(/<\/?(?:response|answer|output|result)>/gi, '');

	// Clean up citation markers like 【4:2†source】
	content = content.replace(/【[^】]+】/g, '');

	return content;
}

// Post-process LLM patterns (after markdown-it has escaped HTML)
function postprocessLLMPatterns(html: string): string {
	// Handle thinking blocks - they get escaped by markdown-it, so we need to convert them
	// Look for escaped versions: &lt;thinking&gt;...&lt;/thinking&gt;
	// The content is already HTML-escaped by markdown-it, so it's safe to place in the div
	html = html.replace(
		/&lt;thinking&gt;([\s\S]*?)&lt;\/thinking&gt;/gi,
		'<details class="thinking-block"><summary>💭 Thinking...</summary><div class="thinking-content">$1</div></details>'
	);

	// Handle literal tags (defensive - shouldn't occur with html:false, but escape content to be safe)
	html = html.replace(/<thinking>([\s\S]*?)<\/thinking>/gi, (_, content) => {
		return `<details class="thinking-block"><summary>💭 Thinking...</summary><div class="thinking-content">${escapeHtml(content)}</div></details>`;
	});

	return html;
}

// Process KaTeX math expressions
function preprocessMath(content: string): string {
	// Block math: $$ ... $$
	// Use callback to properly escape content for HTML attribute
	content = content.replace(/\$\$([\s\S]*?)\$\$/g, (match, math) => {
		if (math.length > MAX_MATH_EXPRESSION_SIZE) return match;
		return `<div class="math-block" data-math="${escapeHtml(math)}"></div>`;
	});

	// Inline math: $ ... $ (but not $$ or escaped \$)
	// Be careful not to match currency like "$5"
	content = content.replace(/(?<!\$)\$(?!\$)([^\$\n]+?)\$(?!\$)/g, (match, math) => {
		if (math.length > MAX_MATH_EXPRESSION_SIZE) return match;
		return `<span class="math-inline" data-math="${escapeHtml(math)}"></span>`;
	});

	return content;
}

// Process mermaid code blocks
function postprocessMermaid(html: string): string {
	// Find code blocks with language "mermaid" and convert to mermaid divs
	return html.replace(
		/<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g,
		'<div class="mermaid">$1</div>'
	);
}

// Main render function
const md = createMarkdownRenderer();

export function renderMarkdown(content: string): string {
	// ReDoS protection: skip complex regex preprocessing for large content
	const isLargeContent = content.length > MAX_REGEX_CONTENT_SIZE;

	// Preprocess special patterns
	let processed = content;

	// LLM patterns use potentially dangerous [\s\S]*? regexes - skip for large content
	if (!isLargeContent) {
		processed = preprocessLLMPatterns(processed);
	}

	// Callout processing is line-by-line, safer for large content
	processed = preprocessCallouts(processed);

	// Math preprocessing - skip for large content due to regex complexity
	if (!isLargeContent) {
		processed = preprocessMath(processed);
	}

	// Render with markdown-it
	let html = md.render(processed);

	// Postprocess - skip LLM patterns for large content
	html = postprocessMermaid(html);
	if (!isLargeContent) {
		html = postprocessLLMPatterns(html);
	}

	// Wrap in article for styling
	return `<article class="markdown-body">${html}</article>`;
}

// Export for SSR - collect code blocks that need syntax highlighting
export interface CodeBlock {
	lang: string;
	code: string;
	index: number;
}

export function extractCodeBlocks(content: string): CodeBlock[] {
	const blocks: CodeBlock[] = [];
	const regex = /```(\w*)\n([\s\S]*?)```/g;
	let match;
	let index = 0;

	while ((match = regex.exec(content)) !== null) {
		const lang = match[1] || 'text';
		// Skip mermaid blocks - they're handled separately
		if (lang !== 'mermaid') {
			blocks.push({
				lang,
				code: match[2].trim(),
				index: index++
			});
		}
	}

	return blocks;
}

// Client-side highlighter using JavaScript regex engine (no WASM required)
let clientHighlighterPromise: Promise<HighlighterCore> | null = null;

async function getClientHighlighter(): Promise<HighlighterCore> {
	if (!clientHighlighterPromise) {
		clientHighlighterPromise = createHighlighterCore({
			engine: createJavaScriptRegexEngine(),
			themes: [
				import('shiki/themes/github-dark.mjs'),
				import('shiki/themes/github-light.mjs')
			],
			langs: [
				import('shiki/langs/javascript.mjs'),
				import('shiki/langs/typescript.mjs'),
				import('shiki/langs/python.mjs'),
				import('shiki/langs/bash.mjs'),
				import('shiki/langs/shell.mjs'),
				import('shiki/langs/json.mjs'),
				import('shiki/langs/html.mjs'),
				import('shiki/langs/css.mjs'),
				import('shiki/langs/markdown.mjs'),
				import('shiki/langs/yaml.mjs'),
				import('shiki/langs/rust.mjs'),
				import('shiki/langs/go.mjs'),
				import('shiki/langs/sql.mjs')
			]
		});
	}
	return clientHighlighterPromise;
}

// Client-side syntax highlighting for already-rendered code blocks
// Call this on a container element after rendering markdown
export async function highlightCodeBlocks(container: HTMLElement): Promise<void> {
	const highlighter = await getClientHighlighter();
	const codeBlocks = container.querySelectorAll('pre > code[class*="language-"]');

	for (const codeEl of codeBlocks) {
		const pre = codeEl.parentElement;
		if (!pre || pre.classList.contains('shiki')) continue; // Already highlighted

		const langMatch = codeEl.className.match(/language-(\w+)/);
		const lang = langMatch?.[1] || 'plaintext';

		// Skip mermaid blocks
		if (lang === 'mermaid') continue;

		const code = codeEl.textContent || '';

		try {
			const loadedLangs = highlighter.getLoadedLanguages();
			const langToUse = loadedLangs.includes(lang.toLowerCase()) ? lang.toLowerCase() : 'plaintext';

			const highlighted = highlighter.codeToHtml(code, {
				lang: langToUse,
				themes: {
					light: 'github-light',
					dark: 'github-dark'
				},
				defaultColor: 'dark'
			});

			// Replace the pre element with the highlighted version
			const temp = document.createElement('div');
			temp.innerHTML = highlighted;
			const newPre = temp.firstElementChild;
			if (newPre && pre.parentNode) {
				pre.parentNode.replaceChild(newPre, pre);
			}
		} catch {
			// Keep original on error
		}
	}
}

// Async render function for server-side use (no syntax highlighting - client handles it)
export async function renderMarkdownAsync(content: string): Promise<string> {
	return renderMarkdown(content);
}

const SERVER_RENDER_TIMEOUT_MS = 5000;

export async function renderMarkdownWithTimeout(content: string): Promise<string | null> {
	return Promise.race([
		renderMarkdownAsync(content),
		new Promise<null>(resolve => setTimeout(() => resolve(null), SERVER_RENDER_TIMEOUT_MS))
	]);
}
