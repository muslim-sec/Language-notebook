import MarkdownIt from 'markdown-it';
import DOMPurify from 'isomorphic-dompurify';

const BIDI_BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'table', 'th', 'td']);

export type MarkdownRenderOptions = {
	docRelativePath?: string;
	resolveAsset?: (target: string, docRelativePath?: string) => string | null;
};

type RenderEnv = {
	docRelativePath?: string;
	resolveAsset?: (target: string, docRelativePath?: string) => string | null;
};

function normalizePosixPath(baseDir: string, relTarget: string): string {
	const joined = baseDir ? `${baseDir}/${relTarget}` : relTarget;
	const segments: string[] = [];
	for (const part of joined.replaceAll('\\', '/').split('/')) {
		if (!part || part === '.') continue;
		if (part === '..') {
			segments.pop();
		} else {
			segments.push(part);
		}
	}
	return segments.join('/');
}

function defaultResolveRelativeAsset(target: string, docRelativePath?: string): string | null {
	if (!target || /^(https?:|data:|\/)/i.test(target)) return null;
	if (!docRelativePath) return null;
	const cleanTarget = target.split('#')[0]?.split('?')[0] ?? '';
	if (!cleanTarget) return null;
	const lastSlash = docRelativePath.lastIndexOf('/');
	const baseDir = lastSlash >= 0 ? docRelativePath.slice(0, lastSlash) : '';
	const resolved = normalizePosixPath(baseDir, cleanTarget);
	return `/api/vault/asset?path=${encodeURIComponent(resolved)}`;
}

const md = new MarkdownIt({
	html: false,
	linkify: true,
	breaks: false
});

/* Obsidian image embeds: ![[filename.png]] or ![[path/image.png|Alt text]] */
md.inline.ruler.before('image', 'obsidian_embed', (state, silent) => {
	const src = state.src;
	const start = state.pos;
	if (src.charCodeAt(start) !== 0x21 /* ! */ || src.charCodeAt(start + 1) !== 0x5b || src.charCodeAt(start + 2) !== 0x5b) {
		return false;
	}
	const end = src.indexOf(']]', start + 3);
	if (end === -1) return false;
	const inner = src.slice(start + 3, end);
	if (!inner || inner.includes('\n') || inner.includes('[') || inner.includes(']')) return false;
	if (!silent) {
		const pipe = inner.indexOf('|');
		const target = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
		const alt = (pipe === -1 ? target : inner.slice(pipe + 1)).trim();
		const token = state.push('obsidian_embed', 'img', 0);
		token.meta = { target, alt };
	}
	state.pos = end + 2;
	return true;
});

md.renderer.rules.obsidian_embed = (tokens, idx, _options, env) => {
	const renderEnv = env as RenderEnv | undefined;
	const meta = tokens[idx]?.meta as { target: string; alt: string } | undefined;
	const target = meta?.target ?? '';
	const alt = md.utils.escapeHtml(meta?.alt ?? target);
	const resolved =
		renderEnv?.resolveAsset?.(target, renderEnv.docRelativePath) ??
		defaultResolveRelativeAsset(target, renderEnv?.docRelativePath) ??
		`/api/vault/asset?path=${encodeURIComponent(target)}`;
	return `<img src="${md.utils.escapeHtml(resolved)}" alt="${alt}" loading="lazy">`;
};

/* Obsidian wikilinks: [[Target]] or [[Target|Alias]] */
md.inline.ruler.before('link', 'obsidian_wikilink', (state, silent) => {
	const src = state.src;
	const start = state.pos;
	if (src.charCodeAt(start) !== 0x5b || src.charCodeAt(start + 1) !== 0x5b) return false;
	const end = src.indexOf(']]', start + 2);
	if (end === -1) return false;
	const inner = src.slice(start + 2, end);
	if (!inner || inner.includes('\n') || inner.includes('[') || inner.includes(']')) return false;
	if (!silent) {
		const pipe = inner.indexOf('|');
		const target = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
		const label = (pipe === -1 ? target : inner.slice(pipe + 1)).trim();
		const token = state.push('obsidian_wikilink', 'a', 0);
		token.content = label;
		token.meta = { target };
	}
	state.pos = end + 2;
	return true;
});

md.renderer.rules.obsidian_wikilink = (tokens, idx) => {
	const token = tokens[idx];
	const target = String((token?.meta as { target?: string } | undefined)?.target ?? token?.content ?? '');
	return `<a class="internal-link" data-target="${md.utils.escapeHtml(target)}">${md.utils.escapeHtml(token?.content ?? target)}</a>`;
};

md.core.ruler.push('bidi-blocks', (state) => {
	for (const token of state.tokens) {
		if (token.type.endsWith('_open') && BIDI_BLOCK_TAGS.has(token.tag)) {
			token.attrSet('dir', 'auto');
		}
	}
});

const defaultImage =
	md.renderer.rules.image ??
	((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.image = (tokens, idx, options, env, self) => {
	const renderEnv = env as RenderEnv | undefined;
	const token = tokens[idx];
	const rawSrc = String(token?.attrGet('src') ?? '');
	if (rawSrc && !/^(https?:|data:|\/)/i.test(rawSrc)) {
		const resolved =
			renderEnv?.resolveAsset?.(rawSrc, renderEnv.docRelativePath) ??
			defaultResolveRelativeAsset(rawSrc, renderEnv?.docRelativePath);
		if (resolved && token) {
			token.attrSet('src', resolved);
		}
	}
	return defaultImage(tokens, idx, options, env, self);
};

const defaultLinkOpen =
	md.renderer.rules.link_open ??
	((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
	const href = String(tokens[idx]?.attrGet('href') ?? '');
	if (/^https?:\/\//i.test(href)) {
		tokens[idx]?.attrSet('target', '_blank');
		tokens[idx]?.attrSet('rel', 'noopener noreferrer');
	}
	return defaultLinkOpen(tokens, idx, options, env, self);
};

const defaultFence =
	md.renderer.rules.fence ??
	((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.fence = (tokens, idx, options, env, self) => {
	const rendered = defaultFence(tokens, idx, options, env, self);
	return rendered.replace('<pre', '<pre dir="ltr"').replace('<code', '<code dir="ltr"');
};

const defaultCodeInline =
	md.renderer.rules.code_inline ??
	((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
	const rendered = defaultCodeInline(tokens, idx, options, env, self);
	return rendered.replace('<code', '<code dir="ltr"');
};

/** Renders Markdown into sanitized HTML with Obsidian embeds/wikilinks, BiDi `dir="auto"`, and LTR code blocks. */
export function renderMarkdownPreview(source: string, options: MarkdownRenderOptions = {}): string {
	const rawHtml = md.render(source, options);
	return DOMPurify.sanitize(rawHtml, {
		USE_PROFILES: { html: true },
		ADD_TAGS: ['details', 'summary'],
		ADD_ATTR: ['dir', 'target', 'rel', 'data-target', 'loading']
	});
}
