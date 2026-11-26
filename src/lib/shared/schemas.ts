import { z } from 'zod';

export const themeSchema = z.enum(['parchment', 'cocoa-dark', 'sepia']);
export const accentColorSchema = z.enum(['rose', 'sage', 'peach', 'lavender', 'cobalt']);
export const globalFontSchema = z.enum(['monospace', 'sans']);
export const languageFontFamilySchema = z.enum(['printed-sans', 'monospace', 'arabic-sans', 'virgil']);
export const textDirectionSchema = z.enum(['auto', 'ltr', 'rtl']);

export const cefrLevelSchema = z.string().trim().min(1).max(24);

export const languageInputSchema = z.object({
	slug: z
		.string()
		.trim()
		.toLowerCase()
		.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase URL-safe words.'),
	name: z.string().trim().min(1).max(80),
	nativeName: z.string().trim().max(80).default(''),
	flagCode: z.string().trim().max(12).default(''),
	coverImageUrl: z.string().trim().max(500).nullable().optional(),
	cefrLevel: cefrLevelSchema.default('A1'),
	dictionaryUrl: z.string().trim().url().max(500).nullable().optional(),
	speechLang: z.string().trim().min(2).max(35).default('en-US'),
	vocabSchemaJson: z.string().default('[]')
});

export const globalAppearancePatchSchema = z
	.object({
		theme: themeSchema.optional(),
		accent: accentColorSchema.optional(),
		globalFont: globalFontSchema.optional(),
		decorativeHandwriting: z.boolean().optional(),
		fontSizePx: z.number().int().min(13).max(22).optional(),
		ruledPaper: z.boolean().optional()
	})
	.strict();

export const languageTypographyOverridePatchSchema = z
	.object({
		fontFamily: languageFontFamilySchema.nullable().optional(),
		fontSizePx: z.number().int().min(13).max(26).nullable().optional(),
		fontWeight: z.number().int().min(300).max(700).nullable().optional(),
		lineHeight: z
			.string()
			.trim()
			.regex(/^(1\.[2-9]|2(\.0)?)$/, 'Use a decimal line-height between 1.2 and 2.0.')
			.nullable()
			.optional(),
		textDirection: textDirectionSchema.optional()
	})
	.strict();

export type LanguageInput = z.infer<typeof languageInputSchema>;
export type GlobalAppearancePatch = z.infer<typeof globalAppearancePatchSchema>;
export type LanguageTypographyOverridePatch = z.infer<typeof languageTypographyOverridePatchSchema>;
