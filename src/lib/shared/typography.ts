import type {
	GlobalAppearanceSettings,
	LanguageFontFamily,
	LanguageTypographyOverride,
	ScriptFamily,
	TextDirection
} from './contracts';

export const DEFAULT_GLOBAL_SETTINGS: GlobalAppearanceSettings = {
	theme: 'parchment',
	accent: 'rose',
	globalFont: 'monospace',
	decorativeHandwriting: false,
	fontSizePx: 15,
	arabicFontSizePx: 17,
	ruledPaper: false,
	lanReadOnly: true
};

export const FONT_STACKS: Record<LanguageFontFamily, string> = {
	'printed-sans': '"IBM Plex Sans", "IBM Plex Sans Arabic", ui-sans-serif, system-ui, sans-serif',
	monospace: '"JetBrains Mono", "IBM Plex Sans Arabic", "SFMono-Regular", ui-monospace, monospace',
	'arabic-sans': '"IBM Plex Sans Arabic", "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif',
	virgil: '"Virgil", "IBM Plex Sans", "IBM Plex Sans Arabic", sans-serif'
};

const CYRILLIC_SLUGS = new Set(['ru', 'russian', 'uk', 'ukrainian', 'be', 'belarusian', 'bg', 'bulgarian', 'sr', 'serbian']);
const ARABIC_SLUGS = new Set(['ar', 'arabic', 'fa', 'persian', 'ur', 'urdu']);

export type ResolvedLanguageTypography = {
	script: ScriptFamily;
	fontFamilyKey: LanguageFontFamily;
	fontStack: string;
	fontSizePx: number;
	fontWeight: number;
	lineHeight: string;
	textDirection: TextDirection;
	usesHandwriting: boolean;
};

export function detectScriptFamily(languageSlug: string): ScriptFamily {
	const normalized = languageSlug.trim().toLowerCase();
	if (CYRILLIC_SLUGS.has(normalized)) return 'cyrillic';
	if (ARABIC_SLUGS.has(normalized)) return 'arabic';
	return 'latin';
}

export function getDefaultLanguageTypography(languageSlug: string): {
	script: ScriptFamily;
	fontFamily: LanguageFontFamily;
	textDirection: TextDirection;
	lineHeight: string;
} {
	const script = detectScriptFamily(languageSlug);
	if (script === 'cyrillic') {
		// Russian and Cyrillic languages always default to clean, upright printed letterforms.
		return { script, fontFamily: 'printed-sans', textDirection: 'ltr', lineHeight: '1.65' };
	}
	if (script === 'arabic') {
		return { script, fontFamily: 'arabic-sans', textDirection: 'rtl', lineHeight: '1.8' };
	}
	return { script, fontFamily: 'printed-sans', textDirection: 'auto', lineHeight: '1.65' };
}

/**
 * Resolves effective learning-content typography by combining language script defaults
 * with optional per-language overrides, strictly isolated from global decorative Virgil settings.
 */
export function resolveLanguageTypography(
	globalSettings: GlobalAppearanceSettings,
	languageSlug: string,
	override?: Partial<LanguageTypographyOverride> | null
): ResolvedLanguageTypography {
	const defaults = getDefaultLanguageTypography(languageSlug);
	let fontFamilyKey: LanguageFontFamily = override?.fontFamily ?? defaults.fontFamily;

	// Never let handwritten Virgil become the typeface for Russian/Cyrillic study text.
	if (defaults.script === 'cyrillic' && fontFamilyKey === 'virgil') {
		fontFamilyKey = 'printed-sans';
	}

	const fontSizePx = override?.fontSizePx ?? globalSettings.fontSizePx;
	const fontWeight = override?.fontWeight ?? 400;
	const lineHeight = override?.lineHeight ?? defaults.lineHeight;
	const textDirection = override?.textDirection ?? defaults.textDirection;

	return {
		script: defaults.script,
		fontFamilyKey,
		fontStack: FONT_STACKS[fontFamilyKey],
		fontSizePx,
		fontWeight,
		lineHeight,
		textDirection,
		usesHandwriting: fontFamilyKey === 'virgil'
	};
}
