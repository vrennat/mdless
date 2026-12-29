import { syntaxTree } from '@codemirror/language';
import type { Range } from '@codemirror/state';
import {
	Decoration,
	EditorView,
	ViewPlugin,
	WidgetType,
	type DecorationSet,
	type ViewUpdate,
} from '@codemirror/view';
import type { SyntaxNodeRef } from '@lezer/common';

class HiddenSyntaxWidget extends WidgetType {
	toDOM(): HTMLElement {
		const marker = document.createElement('span');
		marker.className = 'cm-md-hidden-syntax';
		marker.setAttribute('aria-hidden', 'true');
		return marker;
	}
}

const hiddenSyntaxWidget = new HiddenSyntaxWidget();

class MarkerWidget extends WidgetType {
	constructor(
		private readonly text: string,
		private readonly className: string,
	) {
		super();
	}

	eq(other: MarkerWidget): boolean {
		return other.text === this.text && other.className === this.className;
	}

	toDOM(): HTMLElement {
		const marker = document.createElement('span');
		marker.className = this.className;
		marker.textContent = this.text;
		marker.setAttribute('aria-hidden', 'true');
		return marker;
	}
}

class HorizontalRuleWidget extends WidgetType {
	toDOM(): HTMLElement {
		const rule = document.createElement('span');
		rule.className = 'cm-md-horizontal-rule';
		rule.setAttribute('aria-hidden', 'true');
		return rule;
	}
}

function isEditing(node: SyntaxNodeRef, cursor: number): boolean {
	const parent = node.node.parent;
	const editingRange = parent && parent.name !== 'Document' ? parent : node.node;
	return cursor >= editingRange.from && cursor <= editingRange.to;
}

function addLineDecoration(
	view: EditorView,
	lineNumber: number,
	className: string,
	ranges: Range<Decoration>[],
	seen: Set<string>,
): void {
	if (lineNumber < 1 || lineNumber > view.state.doc.lines) return;
	const line = view.state.doc.line(lineNumber);
	const key = `${line.from}:${className}`;
	if (seen.has(key)) return;
	seen.add(key);
	ranges.push(Decoration.line({ class: className }).range(line.from));
}

function addBlockLines(
	view: EditorView,
	node: SyntaxNodeRef,
	className: string,
	ranges: Range<Decoration>[],
	seen: Set<string>,
): void {
	const first = view.state.doc.lineAt(node.from).number;
	const last = view.state.doc.lineAt(Math.max(node.from, node.to - 1)).number;
	for (let line = first; line <= last; line += 1) {
		addLineDecoration(view, line, className, ranges, seen);
	}
}

export function buildLivePreviewDecorations(view: EditorView): DecorationSet {
	const ranges: Range<Decoration>[] = [];
	const lineDecorations = new Set<string>();
	const cursor = view.state.selection.main.head;
	const doc = view.state.doc;

	for (const visible of view.visibleRanges) {
		syntaxTree(view.state).iterate({
			from: visible.from,
			to: visible.to,
			enter: (node) => {
				const editing = isEditing(node, cursor);

				if (/^ATXHeading[1-6]$/.test(node.name)) {
					const level = node.name.at(-1);
					addBlockLines(view, node, `cm-md-heading cm-md-heading-${level}`, ranges, lineDecorations);
					return;
				}

				switch (node.name) {
					case 'StrongEmphasis':
						ranges.push(Decoration.mark({ class: 'cm-md-strong' }).range(node.from, node.to));
						break;
					case 'Emphasis':
						ranges.push(Decoration.mark({ class: 'cm-md-emphasis' }).range(node.from, node.to));
						break;
					case 'Strikethrough':
						ranges.push(Decoration.mark({ class: 'cm-md-strikethrough' }).range(node.from, node.to));
						break;
					case 'InlineCode':
						ranges.push(Decoration.mark({ class: 'cm-md-inline-code' }).range(node.from, node.to));
						break;
					case 'Link':
						ranges.push(Decoration.mark({ class: 'cm-md-link' }).range(node.from, node.to));
						break;
					case 'Blockquote':
						addBlockLines(view, node, 'cm-md-blockquote', ranges, lineDecorations);
						break;
					case 'FencedCode':
						addBlockLines(view, node, 'cm-md-code-block', ranges, lineDecorations);
						break;
					case 'HorizontalRule':
						if (!editing) {
							ranges.push(
								Decoration.replace({ widget: new HorizontalRuleWidget() }).range(node.from, node.to),
							);
						}
						break;
					case 'ListMark':
						if (!editing) {
							const source = doc.sliceString(node.from, node.to);
							const isTask = /^\s*\[[ xX]\]/.test(doc.sliceString(node.to, Math.min(doc.length, node.to + 6)));
							const marker = isTask ? '' : /^\d/.test(source) ? source : '•';
							ranges.push(
								Decoration.replace({ widget: new MarkerWidget(marker, 'cm-md-list-marker') }).range(node.from, node.to),
							);
						}
						break;
					case 'TaskMarker':
						if (!editing) {
							const checked = /x/i.test(doc.sliceString(node.from, node.to));
							ranges.push(
								Decoration.replace({
									widget: new MarkerWidget(checked ? '☑' : '☐', `cm-md-task-marker${checked ? ' checked' : ''}`),
								}).range(node.from, node.to),
							);
						}
						break;
					case 'HeaderMark':
					case 'QuoteMark': {
						if (!editing && node.to > node.from) {
							let replacementEnd = node.to;
							while (replacementEnd < doc.length && /[\t ]/.test(doc.sliceString(replacementEnd, replacementEnd + 1))) {
								replacementEnd += 1;
							}
							ranges.push(Decoration.replace({ widget: hiddenSyntaxWidget }).range(node.from, replacementEnd));
						}
						break;
					}
					case 'EmphasisMark':
					case 'StrikethroughMark':
					case 'CodeMark':
					case 'CodeInfo':
					case 'LinkMark':
					case 'URL':
						if (!editing && node.to > node.from) {
							ranges.push(Decoration.replace({ widget: hiddenSyntaxWidget }).range(node.from, node.to));
						}
						break;
				}
			},
		});
	}

	return Decoration.set(ranges, true);
}

export const livePreview = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;

		constructor(view: EditorView) {
			this.decorations = buildLivePreviewDecorations(view);
		}

		update(update: ViewUpdate): void {
			if (update.docChanged || update.selectionSet || update.viewportChanged) {
				this.decorations = buildLivePreviewDecorations(update.view);
			}
		}
	},
	{ decorations: (plugin) => plugin.decorations },
);
