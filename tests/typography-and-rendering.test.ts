import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderMarkdownPreview } from '../src/lib/shared/markdown';
import { DEFAULT_GLOBAL_SETTINGS, resolveLanguageTypography } from '../src/lib/shared/typography';

describe('Self-Hosted Typography Assets & Offline Guarantees', () => {
	it('bundles every referenced woff2 font locally with zero external CDN dependencies', async () => {
		const css = await readFile(join(process.cwd(), 'src', 'app.css'), 'utf8');
		const html = await readFile(join(process.cwd(), 'src', 'app.html'), 'utf8');

		// Verify zero external font CDNs
		expect(css).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com/i);
		expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com/i);

		// Verify all required families are declared via @font-face
		expect(css).toContain('font-family: "Virgil"');
		expect(css).toContain('font-family: "IBM Plex Sans Arabic"');
		expect(css).toContain('font-family: "IBM Plex Sans"');
		expect(css).toContain('font-family: "JetBrains Mono"');

		// Verify every local /fonts/*.woff2 URL exists and begins with the WOFF2 signature ("wOF2")
		const matches = [...css.matchAll(/url\("(\/fonts\/[^"]+\.woff2)"\)/g)];
		expect(matches.length).toBeGreaterThanOrEqual(21);

		for (const match of matches) {
			const relativeUrl = match[1];
			expect(relativeUrl).toBeDefined();
			const bytes = await readFile(join(process.cwd(), 'static', relativeUrl!.slice(1)));
			expect(bytes.subarray(0, 4).toString('ascii'), `${relativeUrl} must be a valid WOFF2 binary`).toBe('wOF2');
		}
	});
});

describe('Language-Specific Typography Separation & Russian Printed Cyrillic Rule', () => {
	it('enforces standard printed Cyrillic typography for Russian even when decorative Virgil is globally enabled', () => {
		const globalWithVirgil = { ...DEFAULT_GLOBAL_SETTINGS, decorativeHandwriting: true };
		const russian = resolveLanguageTypography(globalWithVirgil, 'russian');

		expect(russian.script).toBe('cyrillic');
		expect(russian.fontFamilyKey).toBe('printed-sans');
		expect(russian.usesHandwriting).toBe(false);
		expect(russian.fontStack).toContain('IBM Plex Sans');
		expect(russian.fontStack.toLowerCase()).not.toContain('virgil');
		expect(russian.fontStack.toLowerCase()).not.toContain('cursive');
		expect(russian.textDirection).toBe('ltr');

		// Defensive safeguard even if a corrupted override ever tried to request Virgil for Russian
		const russianForced = resolveLanguageTypography(globalWithVirgil, 'russian', { fontFamily: 'virgil' });
		expect(russianForced.fontFamilyKey).toBe('printed-sans');
		expect(russianForced.usesHandwriting).toBe(false);
	});

	it('resolves Arabic RTL and English LTR independently with per-language overrides', () => {
		const arabic = resolveLanguageTypography(DEFAULT_GLOBAL_SETTINGS, 'arabic');
		expect(arabic.script).toBe('arabic');
		expect(arabic.fontFamilyKey).toBe('arabic-sans');
		expect(arabic.fontStack).toContain('IBM Plex Sans Arabic');
		expect(arabic.textDirection).toBe('rtl');

		const english = resolveLanguageTypography(DEFAULT_GLOBAL_SETTINGS, 'english', {
			fontFamily: 'monospace',
			fontSizePx: 18,
			lineHeight: '1.7'
		});
		expect(english.script).toBe('latin');
		expect(english.fontFamilyKey).toBe('monospace');
		expect(english.fontStack).toContain('JetBrains Mono');
		expect(english.fontSizePx).toBe(18);
		expect(english.lineHeight).toBe('1.7');
	});
});

describe('Multilingual & Markdown Rendering Smoke Tests', () => {
	it('renders Arabic RTL, English LTR, Russian Cyrillic, and mixed bilingual blocks with BiDi dir="auto"', () => {
		const samples = [
			'الأبجدية الروسية تتكون من 33 حرفاً.',
			'Language Notebook keeps your Markdown notes local.',
			'Русский язык: молоко, говорить, сегодня, дерево.',
			'قواعد النبرة (Stress) تساعد على النطق الصحيح في English وРусский.',
			'كلمة молоко تعني حليب في اللغة الروسية.'
		];

		for (const sample of samples) {
			const html = renderMarkdownPreview(sample);
			expect(html).toContain('<p dir="auto">');
			expect(html).toContain(sample);
		}
	});

	it('renders headings, tables, lists, links, images, and LTR code blocks safely while stripping XSS', () => {
		const markdown = `# الأبجدية الروسية

## Lesson 2 — Syllables (Слог)

تُكتب اللغة الروسية بالأبجدية السيريلية.

| الحرف | Russian | IPA |
| --- | --- | --- |
| أ | А а | [a] |
| أو | О о | [o] |

- First bullet point with **молоко**
- Second point with [Reverso Context](https://context.reverso.net/) and [bad](javascript:alert(1))

1. Ordered step one
2. Ordered step two

![Russian Alphabet Chart](/images/alphabet.png)

Inline \`молоко\` and fenced code:

\`\`\`ts
const greeting = "Привет";
\`\`\`

<script>alert("xss")</script>
`;

		const html = renderMarkdownPreview(markdown);

		expect(html).toContain('<h1 dir="auto">الأبجدية الروسية</h1>');
		expect(html).toContain('<h2 dir="auto">Lesson 2 — Syllables (Слог)</h2>');
		expect(html).toContain('<table dir="auto">');
		expect(html).toContain('<th dir="auto">Russian</th>');
		expect(html).toContain('<td dir="auto">А а</td>');
		expect(html).toContain('<ul dir="auto">');
		expect(html).toContain('<ol dir="auto">');
		expect(html).toContain('<li dir="auto">');
		expect(html).toContain('target="_blank"');
		expect(html).toContain('rel="noopener noreferrer"');
		expect(html).toContain('<img src="/images/alphabet.png" alt="Russian Alphabet Chart">');
		expect(html).toContain('<code dir="ltr">молоко</code>');
		expect(html).toContain('<pre dir="ltr"><code dir="ltr"');
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('href="javascript:');
	});
});
