// Type declarations for markdown-it plugins without @types packages

declare module 'markdown-it-footnote' {
	import MarkdownIt from 'markdown-it';
	const plugin: MarkdownIt.PluginSimple;
	export default plugin;
}

declare module 'markdown-it-mark' {
	import MarkdownIt from 'markdown-it';
	const plugin: MarkdownIt.PluginSimple;
	export default plugin;
}

declare module 'markdown-it-sub' {
	import MarkdownIt from 'markdown-it';
	const plugin: MarkdownIt.PluginSimple;
	export default plugin;
}

declare module 'markdown-it-sup' {
	import MarkdownIt from 'markdown-it';
	const plugin: MarkdownIt.PluginSimple;
	export default plugin;
}

declare module 'markdown-it-task-lists' {
	import MarkdownIt from 'markdown-it';
	interface TaskListOptions {
		enabled?: boolean;
		label?: boolean;
		labelAfter?: boolean;
	}
	const plugin: MarkdownIt.PluginWithOptions<TaskListOptions>;
	export default plugin;
}

declare module 'markdown-it-container' {
	import MarkdownIt from 'markdown-it';
	interface ContainerOptions {
		validate?: (params: string) => boolean;
		render?: (tokens: any[], idx: number) => string;
		marker?: string;
	}
	const plugin: MarkdownIt.PluginWithOptions<ContainerOptions>;
	export default plugin;
}
