import { afterEach, describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { GFM } from '@lezer/markdown';
import { livePreview } from '$lib/workspace/livePreview';

const views: EditorView[] = [];

function createView(doc: string, cursor: number): EditorView {
	const parent = document.createElement('div');
	document.body.append(parent);
	const view = new EditorView({
		parent,
		state: EditorState.create({
			doc,
			selection: { anchor: cursor },
			extensions: [markdown({ extensions: GFM }), livePreview],
		}),
	});
	views.push(view);
	return view;
}

afterEach(() => {
	for (const view of views.splice(0)) {
		view.dom.parentElement?.remove();
		view.destroy();
	}
});

describe('live preview', () => {
	it('hides heading source until the heading is edited', () => {
		const view = createView('# Heading\n\nBody', 12);
		expect(view.dom.querySelector('.cm-md-heading-1')?.textContent).toBe('Heading');
		expect(view.dom.textContent).not.toContain('# Heading');

		view.dispatch({ selection: { anchor: 3 } });
		expect(view.dom.textContent).toContain('# Heading');
	});

	it('reveals only the inline element being edited', () => {
		const source = '**bold** and *italic*';
		const view = createView(source, 3);
		expect(view.dom.textContent).toContain('**bold**');
		expect(view.dom.textContent).not.toContain('*italic*');
	});

	it('hides GFM formatting markers outside the edited element', () => {
		const source = '**bold** and ~~done~~\n\nBody';
		const view = createView(source, source.length);
		expect(view.dom.textContent).toContain('bold and done');
		expect(view.dom.textContent).not.toContain('**');
		expect(view.dom.textContent).not.toContain('~~');
	});

	it('removes blockquote marker whitespace outside the active element', () => {
		const source = '> Quoted\n\nBody';
		const view = createView(source, source.length);
		expect(view.dom.querySelector('.cm-md-blockquote')?.textContent).toBe('Quoted');
	});

	it('renders horizontal rules outside the active element', () => {
		const source = 'Before\n\n---\n\nAfter';
		const view = createView(source, source.length);
		expect(view.dom.querySelector('.cm-md-horizontal-rule')).not.toBeNull();
		expect(view.dom.textContent).not.toContain('---');
	});

	it('renders list and task markers without changing the document', () => {
		const source = '- item\n- [x] done\n\nBody';
		const view = createView(source, source.length);
		expect(view.dom.textContent).toContain('• item');
		expect(view.dom.textContent).toContain('☑ done');
		expect(view.state.doc.toString()).toBe(source);
	});
});
