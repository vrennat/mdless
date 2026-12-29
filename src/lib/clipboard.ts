// Clipboard utilities for copy/paste compatibility with Notion, Linear, Slack

export interface ClipboardFormat {
	plain: string;
	html: string;
	slack?: string;
}

/**
 * Convert markdown to Slack's mrkdwn format
 * Slack uses slightly different syntax:
 * - *bold* instead of **bold**
 * - _italic_ (same)
 * - ~strike~ instead of ~~strike~~
 * - No nested formatting support
 */
export function markdownToSlackMrkdwn(markdown: string): string {
	let result = markdown;

	// Convert bold: **text** -> *text*
	result = result.replace(/\*\*([^*]+)\*\*/g, '*$1*');

	// Convert strikethrough: ~~text~~ -> ~text~
	result = result.replace(/~~([^~]+)~~/g, '~$1~');

	// Convert inline code: already uses backticks, same format

	// Convert code blocks: already uses triple backticks, same format

	// Convert headers to bold (Slack doesn't have headers)
	result = result.replace(/^#{1,6}\s+(.+)$/gm, '*$1*');

	// Convert links: [text](url) -> <url|text>
	result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<$2|$1>');

	// Convert unordered lists: - item -> • item
	result = result.replace(/^[-*+]\s+/gm, '• ');

	// Convert blockquotes: > text -> > text (same, but ensure spacing)
	result = result.replace(/^>\s*/gm, '> ');

	return result;
}

/**
 * Normalize markdown from various sources (Notion, Linear, Slack)
 * to standard GFM that our renderer handles well
 */
export function normalizeMarkdown(content: string): string {
	let result = content;

	// Normalize line endings
	result = result.replace(/\r\n/g, '\n');
	result = result.replace(/\r/g, '\n');

	// Fix Notion's sometimes weird list formatting
	// Notion can export "• " as list markers
	result = result.replace(/^•\s+/gm, '- ');

	// Fix Slack's mrkdwn to markdown
	// Convert Slack bold *text* to markdown **text** (but not if already **)
	// This is tricky - only convert single asterisks that aren't part of double
	result = result.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '**$1**');

	// Convert Slack links <url|text> to [text](url)
	result = result.replace(/<([^|>]+)\|([^>]+)>/g, '[$2]($1)');

	// Convert bare Slack links <url> to [url](url)
	result = result.replace(/<(https?:\/\/[^|>]+)>/g, '[$1]($1)');

	// Convert Slack strikethrough ~text~ to ~~text~~ (but not if already ~~)
	result = result.replace(/(?<!~)~([^~\n]+)~(?!~)/g, '~~$1~~');

	// Normalize multiple blank lines to max 2
	result = result.replace(/\n{3,}/g, '\n\n');

	// Trim trailing whitespace from lines
	result = result.replace(/[ \t]+$/gm, '');

	return result.trim();
}

/**
 * Copy content to clipboard with multiple formats for best compatibility
 */
export async function copyWithFormats(formats: ClipboardFormat): Promise<boolean> {
	try {
		// Use the Clipboard API with multiple formats
		const clipboardItems = [
			new ClipboardItem({
				'text/plain': new Blob([formats.plain], { type: 'text/plain' }),
				'text/html': new Blob([formats.html], { type: 'text/html' })
			})
		];

		await navigator.clipboard.write(clipboardItems);
		return true;
	} catch {
		// Fallback to basic text copy
		try {
			await navigator.clipboard.writeText(formats.plain);
			return true;
		} catch {
			// Final fallback: execCommand
			const textarea = document.createElement('textarea');
			textarea.value = formats.plain;
			textarea.style.position = 'fixed';
			textarea.style.opacity = '0';
			document.body.appendChild(textarea);
			textarea.select();
			const success = document.execCommand('copy');
			document.body.removeChild(textarea);
			return success;
		}
	}
}

/**
 * Generate clean HTML for clipboard that pastes well into Notion/Linear
 */
export function markdownToClipboardHtml(markdown: string, renderedHtml: string): string {
	// Wrap in a div with proper styling hints
	// Notion and Linear look at the HTML structure when pasting
	return `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
pre, code { font-family: monospace; }
</style>
</head>
<body>
<!--StartFragment-->
${renderedHtml}
<!--EndFragment-->
</body>
</html>`.trim();
}

/**
 * Detect if content looks like it came from Slack
 */
export function looksLikeSlackContent(content: string): boolean {
	// Slack-specific patterns
	const slackPatterns = [
		/<https?:\/\/[^>]+>/,  // Slack auto-links
		/<@[A-Z0-9]+>/,        // User mentions
		/<#[A-Z0-9]+>/,        // Channel mentions
		/:\w+:/                // Emoji shortcodes
	];

	return slackPatterns.some(pattern => pattern.test(content));
}

/**
 * Detect if content looks like it came from Notion
 */
export function looksLikeNotionContent(content: string): boolean {
	// Notion-specific patterns
	const notionPatterns = [
		/\[\[.*?\]\]/,         // Notion page links
		/@\w+/,                // Mentions
		/\/\w+/                // Slash commands (if accidentally included)
	];

	return notionPatterns.some(pattern => pattern.test(content));
}
