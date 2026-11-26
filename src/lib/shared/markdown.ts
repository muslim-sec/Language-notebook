import MarkdownIt from 'markdown-it';
import DOMPurify from 'isomorphic-dompurify';

const BIDI_BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'table', 'th', 'td']);

const md = new MarkdownIt({
	html: false,
	linkify: true,
	breaks: false
});

md.core.ruler.push('bidi-blocks', (state) => {
	for (const token of state.tokens) {
		if (token.type.endsWith('_open') && BIDI_BLOCK_TAGS.has(token.tag)) {
			token.attrSet('dir', 'auto');
		}
	}
});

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

/** Renders Markdown into sanitized HTML with per-block BiDi `dir="auto"` and LTR code blocks. */
export function renderMarkdownPreview(source: string): string {
	const rawHtml = md.render(source);
	return DOMPurify.sanitize(rawHtml, {
		USE_PROFILES: { html: true },
		ADD_ATTR: ['dir', 'target', 'rel']
	});
}
