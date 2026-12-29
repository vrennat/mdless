import { describe, it, expect } from 'vitest';
import { renderMarkdown, extractCodeBlocks } from '$lib/markdown';

describe('renderMarkdown', () => {
	it('renders basic markdown', () => {
		const html = renderMarkdown('# Hello World');
		expect(html).toContain('<h1>');
		expect(html).toContain('Hello World');
		expect(html).toContain('</h1>');
	});

	it('renders paragraphs', () => {
		const html = renderMarkdown('This is a paragraph.');
		expect(html).toContain('<p>');
		expect(html).toContain('This is a paragraph.');
	});

	it('renders bold and italic', () => {
		const html = renderMarkdown('**bold** and _italic_');
		expect(html).toContain('<strong>bold</strong>');
		expect(html).toContain('<em>italic</em>');
	});

	it('renders links', () => {
		const html = renderMarkdown('[Click here](https://example.com)');
		expect(html).toContain('<a href="https://example.com"');
		expect(html).toContain('Click here');
	});

	it('renders code blocks', () => {
		const html = renderMarkdown('```javascript\nconst x = 1;\n```');
		expect(html).toContain('<pre>');
		expect(html).toContain('<code');
		expect(html).toContain('const x = 1;');
	});

	it('renders inline code', () => {
		const html = renderMarkdown('Use `npm install`');
		expect(html).toContain('<code>npm install</code>');
	});

	it('renders unordered lists', () => {
		const html = renderMarkdown('- Item 1\n- Item 2');
		expect(html).toContain('<ul>');
		expect(html).toContain('<li>');
		expect(html).toContain('Item 1');
		expect(html).toContain('Item 2');
	});

	it('renders ordered lists', () => {
		const html = renderMarkdown('1. First\n2. Second');
		expect(html).toContain('<ol>');
		expect(html).toContain('First');
		expect(html).toContain('Second');
	});

	it('renders blockquotes', () => {
		const html = renderMarkdown('> This is a quote');
		expect(html).toContain('<blockquote>');
		expect(html).toContain('This is a quote');
	});

	it('renders tables', () => {
		const md = `| Header 1 | Header 2 |
| --- | --- |
| Cell 1 | Cell 2 |`;
		const html = renderMarkdown(md);
		expect(html).toContain('<table>');
		expect(html).toContain('<th>');
		expect(html).toContain('Header 1');
		expect(html).toContain('<td>');
		expect(html).toContain('Cell 1');
	});

	it('renders task lists', () => {
		const html = renderMarkdown('- [x] Done\n- [ ] Todo');
		expect(html).toContain('type="checkbox"');
		expect(html).toContain('Done');
		expect(html).toContain('Todo');
	});

	it('renders strikethrough', () => {
		const html = renderMarkdown('~~deleted~~');
		expect(html).toContain('<s>deleted</s>');
	});

	it('renders footnotes', () => {
		const html = renderMarkdown('Text with footnote[^1]\n\n[^1]: Footnote content');
		expect(html).toContain('footnote');
	});

	it('renders highlights', () => {
		const html = renderMarkdown('==highlighted text==');
		expect(html).toContain('<mark>highlighted text</mark>');
	});

	it('renders subscript', () => {
		const html = renderMarkdown('H~2~O');
		expect(html).toContain('<sub>2</sub>');
	});

	it('renders superscript', () => {
		const html = renderMarkdown('x^2^');
		expect(html).toContain('<sup>2</sup>');
	});

	it('wraps output in article with markdown-body class', () => {
		const html = renderMarkdown('Hello');
		expect(html).toContain('<article class="markdown-body">');
		expect(html).toContain('</article>');
	});
});

describe('renderMarkdown - callouts', () => {
	it('renders note callouts', () => {
		const html = renderMarkdown('> [!NOTE]\n> This is a note');
		expect(html).toContain('callout');
		expect(html).toContain('callout-note');
		expect(html).toContain('This is a note');
	});

	it('renders warning callouts', () => {
		const html = renderMarkdown('> [!WARNING]\n> Be careful');
		expect(html).toContain('callout-warning');
		expect(html).toContain('Be careful');
	});

	it('renders tip callouts', () => {
		const html = renderMarkdown('> [!TIP]\n> Pro tip');
		expect(html).toContain('callout-tip');
		expect(html).toContain('Pro tip');
	});

	it('renders callouts with custom titles', () => {
		const html = renderMarkdown('> [!NOTE] Custom Title\n> Content here');
		expect(html).toContain('Custom Title');
	});
});

describe('renderMarkdown - LLM patterns', () => {
	it('renders thinking blocks as collapsible', () => {
		const html = renderMarkdown('<thinking>My thoughts here</thinking>');
		expect(html).toContain('<details');
		expect(html).toContain('thinking-block');
		expect(html).toContain('My thoughts here');
	});

	it('strips artifact wrapper tags', () => {
		const html = renderMarkdown('<artifact>Content inside</artifact>');
		expect(html).toContain('Content inside');
		expect(html).not.toContain('<artifact');
	});

	it('converts tool_call to code blocks', () => {
		const html = renderMarkdown('<tool_call>some_tool()</tool_call>');
		expect(html).toContain('<pre>');
		expect(html).toContain('some_tool()');
	});

	it('removes citation markers', () => {
		const html = renderMarkdown('Some text【4:2†source】more text');
		expect(html).not.toContain('【');
		expect(html).not.toContain('】');
		expect(html).toContain('Some text');
		expect(html).toContain('more text');
	});
});

describe('renderMarkdown - math', () => {
	it('marks inline math for client-side rendering', () => {
		const html = renderMarkdown('The equation $E = mc^2$ is famous');
		expect(html).toContain('math-inline');
		expect(html).toContain('data-math');
	});

	it('marks block math for client-side rendering', () => {
		const html = renderMarkdown('$$\nx^2 + y^2 = z^2\n$$');
		expect(html).toContain('math-block');
		expect(html).toContain('data-math');
	});
});

describe('renderMarkdown - mermaid', () => {
	it('creates mermaid div for diagrams', () => {
		const html = renderMarkdown('```mermaid\ngraph TD\nA --> B\n```');
		expect(html).toContain('<div class="mermaid">');
		expect(html).toContain('graph TD');
	});
});

describe('extractCodeBlocks', () => {
	it('extracts code blocks from markdown', () => {
		const md = `
\`\`\`javascript
const x = 1;
\`\`\`

\`\`\`python
print("hello")
\`\`\`
`;
		const blocks = extractCodeBlocks(md);
		expect(blocks).toHaveLength(2);
		expect(blocks[0].lang).toBe('javascript');
		expect(blocks[0].code).toBe('const x = 1;');
		expect(blocks[1].lang).toBe('python');
		expect(blocks[1].code).toBe('print("hello")');
	});

	it('skips mermaid blocks', () => {
		const md = `
\`\`\`mermaid
graph TD
\`\`\`

\`\`\`javascript
const x = 1;
\`\`\`
`;
		const blocks = extractCodeBlocks(md);
		expect(blocks).toHaveLength(1);
		expect(blocks[0].lang).toBe('javascript');
	});

	it('handles blocks without language', () => {
		const md = '```\nplain text\n```';
		const blocks = extractCodeBlocks(md);
		expect(blocks).toHaveLength(1);
		expect(blocks[0].lang).toBe('text');
	});
});

describe('renderMarkdown - security', () => {
	it('handles deeply nested blockquotes without crashing', () => {
		const nested = '>'.repeat(200) + ' deep content';
		const html = renderMarkdown(nested);
		expect(html).toBeDefined();
		expect(html).toContain('markdown-body');
	});

	it('does not process very long math expressions', () => {
		const longMath = '$' + 'x'.repeat(20000) + '$';
		const html = renderMarkdown(longMath);
		expect(html).not.toContain('math-inline');
		expect(html).not.toContain('data-math');
	});
});
