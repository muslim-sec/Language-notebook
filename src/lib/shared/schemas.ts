import { z } from 'zod';

export const themeSchema = z.enum(['parchment', 'cocoa-dark', 'sepia']);
export const accentColorSchema = z.enum(['rose', 'sage', 'peach', 'lavender', 'cobalt']);
export const globalFontSchema = z.enum(['monospace', 'sans']);
export const languageFontFamilySchema = z.enum(['printed-sans', 'monospace', 'arabic-sans', 'virgil']);
export const textDirectionSchema = z.enum(['auto', 'ltr', 'rtl']);
export const vaultDocTypeSchema = z.enum(['grammar', 'note', 'reading', 'essay', 'thought']);
export const kanbanStatusSchema = z.enum(['not_started', 'in_progress', 'done', 'to_revise', 'revised']);

export const cefrLevelSchema = z.string().trim().min(1).max(24);

const optionalUrlSchema = z
	.union([z.string().trim().url().max(500), z.literal('')])
	.nullable()
	.transform((value) => (!value ? null : value))
	.optional();

const optionalCoverSchema = z
	.union([z.string().trim().max(500), z.literal('')])
	.nullable()
	.transform((value) => (!value ? null : value))
	.optional();

export const languageInputSchema = z.object({
	slug: z
		.string()
		.trim()
		.toLowerCase()
		.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase URL-safe words.'),
	name: z.string().trim().min(1).max(80),
	nativeName: z.string().trim().max(80).default(''),
	flagCode: z.string().trim().max(12).default(''),
	coverImageUrl: optionalCoverSchema,
	cefrLevel: cefrLevelSchema.default('A1'),
	dictionaryUrl: optionalUrlSchema,
	speechLang: z.string().trim().min(2).max(35).default('en-US'),
	vocabSchemaJson: z.string().default('[]')
});

export const languageUpdateSchema = z
	.object({
		name: z.string().trim().min(1).max(80).optional(),
		nativeName: z.string().trim().max(80).optional(),
		flagCode: z.string().trim().max(12).optional(),
		coverImageUrl: optionalCoverSchema,
		cefrLevel: cefrLevelSchema.optional(),
		dictionaryUrl: optionalUrlSchema,
		speechLang: z.string().trim().min(2).max(35).optional(),
		vocabSchemaJson: z.string().optional(),
		isArchived: z.boolean().optional()
	})
	.strict();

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

export const vaultConfigSchema = z
	.object({
		vaultRootPath: z
			.string()
			.trim()
			.max(1000)
			.nullable()
			.transform((value) => (value === '' ? null : value))
	})
	.strict();

export const vaultDocCreateSchema = z
	.object({
		languageSlug: z
			.string()
			.trim()
			.toLowerCase()
			.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
		docType: vaultDocTypeSchema,
		title: z.string().trim().min(1).max(160),
		level: cefrLevelSchema.nullable().optional(),
		body: z.string().max(500_000).optional()
	})
	.strict();

export const vaultDocSaveSchema = z
	.object({
		content: z.string().max(1_000_000),
		baseSha256: z.string().min(1),
		baseMtimeMs: z.number().nonnegative(),
		forceOverwrite: z.boolean().optional()
	})
	.strict();

export const vaultDocLockSchema = z
	.object({
		isLocked: z.boolean()
	})
	.strict();

export const vaultDocCopySchema = z
	.object({
		content: z.string().max(1_000_000)
	})
	.strict();

export type LanguageInput = z.infer<typeof languageInputSchema>;
export type LanguageUpdateInput = z.infer<typeof languageUpdateSchema>;
export type GlobalAppearancePatch = z.infer<typeof globalAppearancePatchSchema>;
export type LanguageTypographyOverridePatch = z.infer<typeof languageTypographyOverridePatchSchema>;
export type VaultConfigInput = z.infer<typeof vaultConfigSchema>;
export type VaultDocCreateInput = z.infer<typeof vaultDocCreateSchema>;
export type VaultDocSaveInput = z.infer<typeof vaultDocSaveSchema>;
