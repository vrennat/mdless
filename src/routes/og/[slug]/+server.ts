import type { RequestHandler } from './$types';
import { getPasteBySlug } from '$lib/server/db';
import { error } from '@sveltejs/kit';
import { Resvg } from '@cf-wasm/resvg';

function escapeXml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function truncate(str: string, maxLen: number): string {
	if (str.length <= maxLen) return str;
	return str.slice(0, maxLen - 1) + '\u2026';
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
	const words = text.split(/\s+/);
	const lines: string[] = [];
	let currentLine = '';

	for (const word of words) {
		if (lines.length >= maxLines) break;
		const candidate = currentLine ? `${currentLine} ${word}` : word;
		if (candidate.length > maxCharsPerLine && currentLine) {
			lines.push(currentLine);
			currentLine = word;
		} else {
			currentLine = candidate;
		}
	}

	if (currentLine && lines.length < maxLines) {
		lines.push(currentLine);
	} else if (currentLine && lines.length === maxLines) {
		// Truncate last line
		lines[lines.length - 1] = truncate(lines[lines.length - 1], maxCharsPerLine);
	}

	return lines;
}

function generateOgSvg(title: string | null, description: string | null): string {
	const displayTitle = title || 'Untitled paste';
	const titleLines = wrapText(displayTitle, 30, 3);

	// Adjust font size based on title length
	let titleFontSize = 72;
	if (displayTitle.length > 40) titleFontSize = 56;
	if (displayTitle.length > 60) titleFontSize = 48;

	const lineHeight = titleFontSize * 1.3;
	const titleBlockHeight = titleLines.length * lineHeight;
	const titleStartY = 240 - (titleBlockHeight / 2) + titleFontSize;

	const titleElements = titleLines
		.map((line, i) => {
			const y = titleStartY + i * lineHeight;
			return `  <text x="600" y="${y}" text-anchor="middle" font-family="sans-serif" font-size="${titleFontSize}" font-weight="700" fill="#ebdbb2">${escapeXml(line)}</text>`;
		})
		.join('\n');

	const descY = titleStartY + (titleLines.length - 1) * lineHeight + 70;
	const descElement = description
		? `  <text x="600" y="${descY}" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="400" fill="#a89984">${escapeXml(truncate(description, 80))}</text>`
		: '';

	return `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <!-- Background -->
  <rect width="1200" height="630" fill="#1d2021"/>

  <!-- Subtle top accent line -->
  <rect x="0" y="0" width="1200" height="3" fill="#fe8019" opacity="0.6"/>

  <!-- Title -->
${titleElements}

  <!-- Description -->
${descElement}

  <!-- mdless branding -->
  <text x="600" y="560" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="600" fill="#7c6f64">mdless</text>

  <!-- Bottom accent line -->
  <rect x="550" y="580" width="100" height="3" rx="1.5" fill="#fe8019"/>
</svg>`;
}

export const GET: RequestHandler = async ({ params, platform, setHeaders }) => {
	if (!platform?.env) {
		throw error(500, 'Platform environment not available');
	}

	const { DB, CONTENT } = platform.env;
	const { slug } = params;

	const result = await getPasteBySlug(DB, CONTENT, slug);
	if (!result) {
		throw error(404, 'Paste not found');
	}

	const { paste, content } = result;

	// Don't generate OG images for private pastes
	if (paste.isPrivate) {
		throw error(403, 'This paste is private');
	}

	// Extract title from first heading, or fall back to first line
	const h1Match = content.match(/^#\s+(.+)$/m);
	const h2Match = !h1Match ? content.match(/^##?\s+(.+)$/m) : null;
	const firstLineMatch = !h1Match && !h2Match ? content.match(/^\s*(\S.{0,100})/m) : null;
	const title = h1Match ? h1Match[1].trim()
		: h2Match ? h2Match[1].trim()
		: firstLineMatch ? firstLineMatch[1].trim().slice(0, 60) + (firstLineMatch[1].length > 60 ? '\u2026' : '')
		: null;

	const descriptionMatch = content.match(/^(?!#)\s*(\S.{0,200})/m);
	const description = descriptionMatch ? descriptionMatch[1].trim() : null;

	const svg = generateOgSvg(title, description);

	// Convert SVG to PNG (most link previewers don't support SVG OG images)
	const resvg = await Resvg.async(svg, {
		fitTo: { mode: 'width', value: 1200 }
	});
	const pngData = resvg.render();
	const pngBuffer = pngData.asPng();
	const pngBody = new ArrayBuffer(pngBuffer.byteLength);
	new Uint8Array(pngBody).set(pngBuffer);

	setHeaders({
		'Content-Type': 'image/png',
		'Cache-Control': 'public, max-age=86400, s-maxage=604800'
	});

	return new Response(pngBody);
};
