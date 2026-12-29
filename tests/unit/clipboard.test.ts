import { describe, it, expect } from 'vitest';
import {
	markdownToSlackMrkdwn,
	normalizeMarkdown,
	looksLikeSlackContent,
	looksLikeNotionContent
} from '$lib/clipboard';

describe('markdownToSlackMrkdwn', () => {
	it('converts bold syntax', () => {
		expect(markdownToSlackMrkdwn('**bold text**')).toBe('*bold text*');
		expect(markdownToSlackMrkdwn('This is **bold** and more text')).toBe(
			'This is *bold* and more text'
		);
	});

	it('converts strikethrough syntax', () => {
		expect(markdownToSlackMrkdwn('~~strikethrough~~')).toBe('~strikethrough~');
	});

	it('converts headers to bold', () => {
		expect(markdownToSlackMrkdwn('# Header 1')).toBe('*Header 1*');
		expect(markdownToSlackMrkdwn('## Header 2')).toBe('*Header 2*');
		expect(markdownToSlackMrkdwn('### Header 3')).toBe('*Header 3*');
	});

	it('converts links to Slack format', () => {
		expect(markdownToSlackMrkdwn('[Click here](https://example.com)')).toBe(
			'<https://example.com|Click here>'
		);
	});

	it('converts unordered lists', () => {
		const input = `- Item 1
- Item 2
- Item 3`;
		const expected = `• Item 1
• Item 2
• Item 3`;
		expect(markdownToSlackMrkdwn(input)).toBe(expected);
	});

	it('preserves code blocks', () => {
		const input = '```javascript\nconst x = 1;\n```';
		expect(markdownToSlackMrkdwn(input)).toBe(input);
	});

	it('preserves inline code', () => {
		expect(markdownToSlackMrkdwn('Use `npm install` to install')).toBe(
			'Use `npm install` to install'
		);
	});
});

describe('normalizeMarkdown', () => {
	it('normalizes line endings', () => {
		expect(normalizeMarkdown('line1\r\nline2\rline3')).toBe('line1\nline2\nline3');
	});

	it('converts bullet points to list markers', () => {
		expect(normalizeMarkdown('• Item 1\n• Item 2')).toBe('- Item 1\n- Item 2');
	});

	it('converts Slack bold to markdown bold', () => {
		expect(normalizeMarkdown('This is *bold* text')).toBe('This is **bold** text');
	});

	it('converts Slack links to markdown links', () => {
		expect(normalizeMarkdown('<https://example.com|Click here>')).toBe(
			'[Click here](https://example.com)'
		);
		expect(normalizeMarkdown('<https://example.com>')).toBe(
			'[https://example.com](https://example.com)'
		);
	});

	it('converts Slack strikethrough to markdown', () => {
		expect(normalizeMarkdown('This is ~deleted~ text')).toBe('This is ~~deleted~~ text');
	});

	it('normalizes excessive blank lines', () => {
		expect(normalizeMarkdown('line1\n\n\n\nline2')).toBe('line1\n\nline2');
	});

	it('trims trailing whitespace from lines', () => {
		expect(normalizeMarkdown('line1   \nline2\t')).toBe('line1\nline2');
	});

	it('does not double-convert already correct markdown', () => {
		expect(normalizeMarkdown('**already bold**')).toBe('**already bold**');
		expect(normalizeMarkdown('~~already strikethrough~~')).toBe('~~already strikethrough~~');
	});
});

describe('looksLikeSlackContent', () => {
	it('detects Slack auto-links', () => {
		expect(looksLikeSlackContent('Check out <https://slack.com>')).toBe(true);
		expect(looksLikeSlackContent('<http://example.com|link>')).toBe(true);
	});

	it('detects user mentions', () => {
		expect(looksLikeSlackContent('Hey <@U123ABC>')).toBe(true);
	});

	it('detects channel mentions', () => {
		expect(looksLikeSlackContent('See <#C123ABC>')).toBe(true);
	});

	it('detects emoji shortcodes', () => {
		expect(looksLikeSlackContent('Great job :tada:')).toBe(true);
		expect(looksLikeSlackContent(':thumbsup: :rocket:')).toBe(true);
	});

	it('returns false for plain markdown', () => {
		expect(looksLikeSlackContent('# Hello World')).toBe(false);
		expect(looksLikeSlackContent('**bold** and _italic_')).toBe(false);
	});
});

describe('looksLikeNotionContent', () => {
	it('detects Notion page links', () => {
		expect(looksLikeNotionContent('See [[My Page]]')).toBe(true);
	});

	it('detects mentions', () => {
		expect(looksLikeNotionContent('Hey @john')).toBe(true);
	});

	it('returns false for plain markdown', () => {
		expect(looksLikeNotionContent('# Hello World')).toBe(false);
	});
});
