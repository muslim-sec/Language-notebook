export type Theme = 'parchment' | 'cocoa-dark' | 'sepia';

export type AccentColor = 'rose' | 'sage' | 'peach' | 'lavender' | 'cobalt';

export type GlobalFont = 'monospace' | 'sans';

export type LanguageFontFamily = 'printed-sans' | 'monospace' | 'arabic-sans' | 'virgil';

export type TextDirection = 'auto' | 'ltr' | 'rtl';

export type ScriptFamily = 'cyrillic' | 'arabic' | 'latin';

export type GlobalAppearanceSettings = {
	theme: Theme;
	accent: AccentColor;
	globalFont: GlobalFont;
	decorativeHandwriting: boolean;
	fontSizePx: number;
	ruledPaper: boolean;
};

export type LanguageTypographyOverride = {
	languageId: string;
	fontFamily: LanguageFontFamily | null;
	fontSizePx: number | null;
	fontWeight: number | null;
	lineHeight: string | null;
	textDirection: TextDirection;
	updatedAt: number;
};

export type Language = {
	id: string;
	slug: string;
	name: string;
	nativeName: string;
	flagCode: string;
	coverImageUrl: string | null;
	cefrLevel: string;
	dictionaryUrl: string | null;
	speechLang: string;
	vocabSchemaJson: string;
	isArchived: boolean;
};

export type ApiError = {
	code: string;
	message: string;
};
