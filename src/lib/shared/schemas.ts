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

export const grammarKanbanMoveSchema = z
	.object({
		status: kanbanStatusSchema,
		kanbanOrder: z.number().int().min(0).max(10_000).optional(),
		level: cefrLevelSchema.nullable().optional(),
		tags: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
		revisionDueAt: z.number().int().positive().nullable().optional()
	})
	.strict();

export const classificationCreateSchema = z
	.object({
		languageSlug: z
			.string()
			.trim()
			.toLowerCase()
			.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
		name: z.string().trim().min(1).max(60),
		colorToken: accentColorSchema.default('sage')
	})
	.strict();

const vocabMetadataRecordSchema = z.record(z.string().trim().min(1).max(40), z.string().trim().max(300));

export const vocabularyCreateSchema = z
	.object({
		languageSlug: z
			.string()
			.trim()
			.toLowerCase()
			.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
		itemType: z.enum(['word', 'idiom']).default('word'),
		term: z.string().trim().min(1).max(200),
		meaning: z.string().trim().min(1).max(400),
		phonetic: z.string().trim().max(200).nullable().optional(),
		exampleSentence: z.string().trim().max(600).nullable().optional(),
		exampleTranslation: z.string().trim().max(600).nullable().optional(),
		cefrLevel: cefrLevelSchema.nullable().optional(),
		partOfSpeech: z.string().trim().max(60).nullable().optional(),
		classificationId: z.string().trim().max(80).nullable().optional(),
		audioPath: z.string().trim().max(400).nullable().optional(),
		sourceDocumentId: z.string().trim().max(120).nullable().optional(),
		sourceExcerpt: z.string().trim().max(600).nullable().optional(),
		metadata: vocabMetadataRecordSchema.default({}),
		tags: z.array(z.string().trim().min(1).max(40)).max(25).default([]),
		notes: z.string().trim().max(2000).nullable().optional(),
		isFavorite: z.boolean().default(false),
		createFlashcard: z.boolean().default(true)
	})
	.strict();

export const vocabularyUpdateSchema = z
	.object({
		itemType: z.enum(['word', 'idiom']).optional(),
		term: z.string().trim().min(1).max(200).optional(),
		meaning: z.string().trim().min(1).max(400).optional(),
		phonetic: z.string().trim().max(200).nullable().optional(),
		exampleSentence: z.string().trim().max(600).nullable().optional(),
		exampleTranslation: z.string().trim().max(600).nullable().optional(),
		cefrLevel: cefrLevelSchema.nullable().optional(),
		partOfSpeech: z.string().trim().max(60).nullable().optional(),
		classificationId: z.string().trim().max(80).nullable().optional(),
		audioPath: z.string().trim().max(400).nullable().optional(),
		metadata: vocabMetadataRecordSchema.optional(),
		tags: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
		notes: z.string().trim().max(2000).nullable().optional(),
		isFavorite: z.boolean().optional()
	})
	.strict();

export const vocabImportRequestSchema = z
	.object({
		languageSlug: z
			.string()
			.trim()
			.toLowerCase()
			.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
		format: z.enum(['csv', 'md']),
		content: z.string().min(1).max(2_000_000),
		mode: z.enum(['preview', 'commit']),
		resolutions: z
			.record(z.string(), z.enum(['create', 'keep_local', 'use_imported', 'import_as_copy', 'skip']))
			.optional()
	})
	.strict();

export const flashcardRatingSchema = z.enum(['again', 'hard', 'good', 'easy']);

export const flashcardReviewSchema = z
	.object({
		rating: flashcardRatingSchema
	})
	.strict();

export const flashcardSuspendSchema = z
	.object({
		suspended: z.boolean()
	})
	.strict();

export const searchQuerySchema = z.object({
	q: z.string().trim().min(1).max(120),
	language: z
		.string()
		.trim()
		.toLowerCase()
		.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
		.optional(),
	scope: z.enum(['all', 'docs', 'vocab']).default('all'),
	limit: z.coerce.number().int().min(1).max(50).default(24)
});

export type LanguageInput = z.infer<typeof languageInputSchema>;
export type LanguageUpdateInput = z.infer<typeof languageUpdateSchema>;
export type GlobalAppearancePatch = z.infer<typeof globalAppearancePatchSchema>;
export type LanguageTypographyOverridePatch = z.infer<typeof languageTypographyOverridePatchSchema>;
export type VaultConfigInput = z.infer<typeof vaultConfigSchema>;
export type VaultDocCreateInput = z.infer<typeof vaultDocCreateSchema>;
export type VaultDocSaveInput = z.infer<typeof vaultDocSaveSchema>;
export type GrammarKanbanMoveInput = z.infer<typeof grammarKanbanMoveSchema>;
export type ClassificationCreateInput = z.infer<typeof classificationCreateSchema>;
export type VocabularyCreateInput = z.infer<typeof vocabularyCreateSchema>;
export type VocabularyUpdateInput = z.infer<typeof vocabularyUpdateSchema>;
export type VocabImportRequestInput = z.infer<typeof vocabImportRequestSchema>;
export type FlashcardReviewInput = z.infer<typeof flashcardReviewSchema>;
export type FlashcardSuspendInput = z.infer<typeof flashcardSuspendSchema>;
export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
