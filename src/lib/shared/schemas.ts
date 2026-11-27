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
		arabicFontSizePx: z.number().int().min(14).max(26).optional(),
		ruledPaper: z.boolean().optional(),
		lanReadOnly: z.boolean().optional()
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

const optionalSlugSchema = z
	.string()
	.trim()
	.toLowerCase()
	.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
	.nullable()
	.optional();

export const studyTaskCreateSchema = z
	.object({
		kind: z.literal('task'),
		languageSlug: optionalSlugSchema,
		linkedDocumentId: z.string().trim().max(120).nullable().optional(),
		title: z.string().trim().min(1).max(200),
		estimatedMinutes: z.number().int().min(1).max(600).nullable().optional(),
		dueAt: z.number().int().positive().nullable().optional(),
		remindAt: z.number().int().positive().nullable().optional(),
		tags: z.array(z.string().trim().min(1).max(40)).max(15).default([])
	})
	.strict();

export const studyTaskUpdateSchema = z
	.object({
		title: z.string().trim().min(1).max(200).optional(),
		estimatedMinutes: z.number().int().min(1).max(600).nullable().optional(),
		dueAt: z.number().int().positive().nullable().optional(),
		remindAt: z.number().int().positive().nullable().optional(),
		snoozedUntil: z.number().int().positive().nullable().optional(),
		snoozeMinutes: z.number().int().min(5).max(10_080).optional(),
		isCompleted: z.boolean().optional(),
		tags: z.array(z.string().trim().min(1).max(40)).max(15).optional()
	})
	.strict();

export const studyScheduleCreateSchema = z
	.object({
		kind: z.literal('schedule'),
		languageSlug: optionalSlugSchema,
		title: z.string().trim().min(1).max(160),
		activityType: z.string().trim().min(1).max(60).default('study'),
		frequency: z.enum(['daily', 'weekly']).default('weekly'),
		daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).default([1, 3, 5]),
		startTimeHhmm: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM 24h format.'),
		durationMinutes: z.number().int().min(5).max(480).default(30),
		reminderEnabled: z.boolean().default(true)
	})
	.strict();

export const studyScheduleUpdateSchema = z
	.object({
		title: z.string().trim().min(1).max(160).optional(),
		startTimeHhmm: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
		durationMinutes: z.number().int().min(5).max(480).optional(),
		reminderEnabled: z.boolean().optional(),
		isActive: z.boolean().optional()
	})
	.strict();

export const studyEventCreateSchema = z
	.object({
		kind: z.literal('event'),
		languageSlug: optionalSlugSchema,
		title: z.string().trim().min(1).max(160),
		startsAt: z.number().int().positive(),
		durationMinutes: z.number().int().min(5).max(600).default(45),
		notes: z.string().trim().max(1000).nullable().optional()
	})
	.strict();

export const calendarCreateSchema = z.discriminatedUnion('kind', [
	studyTaskCreateSchema,
	studyScheduleCreateSchema,
	studyEventCreateSchema
]);

export const resourceCategorySchema = z.enum(['youtube', 'tools', 'culture']);

export const resourceCreateSchema = z
	.object({
		languageSlug: z
			.string()
			.trim()
			.toLowerCase()
			.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
		category: resourceCategorySchema,
		title: z.string().trim().min(1).max(160),
		url: z
			.string()
			.trim()
			.url()
			.max(800)
			.refine((val) => /^https?:\/\//i.test(val), 'Only http:// and https:// URLs are allowed.'),
		tags: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
		notes: z.string().trim().max(1000).nullable().optional()
	})
	.strict();

export const resourceUpdateSchema = z
	.object({
		category: resourceCategorySchema.optional(),
		title: z.string().trim().min(1).max(160).optional(),
		url: z
			.string()
			.trim()
			.url()
			.max(800)
			.refine((val) => /^https?:\/\//i.test(val), 'Only http:// and https:// URLs are allowed.')
			.optional(),
		tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
		notes: z.string().trim().max(1000).nullable().optional()
	})
	.strict();

export const stickyNoteCreateSchema = z
	.object({
		languageSlug: optionalSlugSchema,
		title: z.string().trim().min(1).max(120),
		body: z.string().trim().max(2000).default(''),
		colorToken: accentColorSchema.default('sage'),
		isPinned: z.boolean().default(false)
	})
	.strict();

export const stickyNoteUpdateSchema = z
	.object({
		title: z.string().trim().min(1).max(120).optional(),
		body: z.string().trim().max(2000).optional(),
		colorToken: accentColorSchema.optional(),
		sortOrder: z.number().int().min(0).max(10_000).optional(),
		isPinned: z.boolean().optional()
	})
	.strict();

export const brainBackupSchema = z.object({
	version: z.literal(1),
	exportedAt: z.string().min(1),
	tables: z.object({
		appSettings: z.array(z.object({ key: z.string(), value: z.string(), updatedAt: z.number() })),
		languages: z.array(
			z.object({
				id: z.string(),
				slug: z.string(),
				name: z.string(),
				nativeName: z.string(),
				flagCode: z.string(),
				coverImageUrl: z.string().nullable(),
				cefrLevel: z.string(),
				dictionaryUrl: z.string().nullable(),
				speechLang: z.string(),
				vocabSchemaJson: z.string(),
				isArchived: z.boolean(),
				createdAt: z.number(),
				updatedAt: z.number()
			})
		),
		languageDisplaySettings: z.array(
			z.object({
				languageId: z.string(),
				fontFamily: z.string().nullable(),
				fontSizePx: z.number().nullable(),
				fontWeight: z.number().nullable(),
				lineHeight: z.string().nullable(),
				textDirection: z.string(),
				updatedAt: z.number()
			})
		),
		classifications: z.array(
			z.object({
				id: z.string(),
				languageId: z.string(),
				name: z.string(),
				colorToken: z.string(),
				createdAt: z.number(),
				updatedAt: z.number()
			})
		),
		vocabularyItems: z.array(
			z.object({
				id: z.string(),
				languageId: z.string(),
				classificationId: z.string().nullable(),
				itemType: z.string(),
				term: z.string(),
				meaning: z.string(),
				phonetic: z.string().nullable(),
				exampleSentence: z.string().nullable(),
				exampleTranslation: z.string().nullable(),
				cefrLevel: z.string().nullable(),
				partOfSpeech: z.string().nullable(),
				audioPath: z.string().nullable(),
				sourceDocumentId: z.string().nullable(),
				sourceExcerpt: z.string().nullable(),
				metadataJson: z.string(),
				tagsJson: z.string(),
				notes: z.string().nullable(),
				isFavorite: z.boolean(),
				deletedAt: z.number().nullable(),
				createdAt: z.number(),
				updatedAt: z.number()
			})
		),
		flashcards: z.array(
			z.object({
				id: z.string(),
				vocabularyId: z.string(),
				languageId: z.string(),
				cardType: z.string(),
				state: z.number(),
				dueAt: z.number(),
				stability: z.number(),
				difficulty: z.number(),
				elapsedDays: z.number(),
				scheduledDays: z.number(),
				learningSteps: z.number(),
				reps: z.number(),
				lapses: z.number(),
				lastReviewAt: z.number().nullable(),
				suspended: z.boolean()
			})
		),
		reviewLogs: z.array(
			z.object({
				id: z.string(),
				flashcardId: z.string(),
				rating: z.number(),
				state: z.number(),
				dueAt: z.number(),
				stability: z.number(),
				difficulty: z.number(),
				elapsedDays: z.number(),
				lastElapsedDays: z.number(),
				scheduledDays: z.number(),
				reviewedAt: z.number()
			})
		),
		studySchedules: z.array(
			z.object({
				id: z.string(),
				languageId: z.string().nullable(),
				title: z.string(),
				activityType: z.string(),
				ruleJson: z.string(),
				startTimeHhmm: z.string(),
				durationMinutes: z.number(),
				reminderEnabled: z.boolean(),
				isActive: z.boolean(),
				createdAt: z.number(),
				updatedAt: z.number()
			})
		),
		studyEvents: z.array(
			z.object({
				id: z.string(),
				languageId: z.string().nullable(),
				title: z.string(),
				startsAt: z.number(),
				durationMinutes: z.number(),
				notes: z.string().nullable(),
				createdAt: z.number(),
				updatedAt: z.number()
			})
		),
		studyTasks: z.array(
			z.object({
				id: z.string(),
				languageId: z.string().nullable(),
				linkedDocumentId: z.string().nullable(),
				scheduleId: z.string().nullable(),
				title: z.string(),
				estimatedMinutes: z.number().nullable(),
				dueAt: z.number().nullable(),
				remindAt: z.number().nullable(),
				snoozedUntil: z.number().nullable(),
				isCompleted: z.boolean(),
				completedAt: z.number().nullable(),
				tagsJson: z.string(),
				createdAt: z.number(),
				updatedAt: z.number()
			})
		),
		studySessions: z.array(
			z.object({
				id: z.string(),
				languageId: z.string().nullable(),
				taskId: z.string().nullable(),
				scheduleId: z.string().nullable(),
				activityType: z.string(),
				startedAt: z.number(),
				endedAt: z.number().nullable(),
				durationMinutes: z.number(),
				notes: z.string().nullable(),
				createdAt: z.number()
			})
		),
		resources: z.array(
			z.object({
				id: z.string(),
				languageId: z.string(),
				category: z.string(),
				title: z.string(),
				url: z.string(),
				tagsJson: z.string(),
				notes: z.string().nullable(),
				createdAt: z.number()
			})
		),
		stickyNotes: z.array(
			z.object({
				id: z.string(),
				languageId: z.string().nullable(),
				title: z.string(),
				body: z.string(),
				colorToken: z.string(),
				sortOrder: z.number(),
				isPinned: z.boolean(),
				updatedAt: z.number()
			})
		)
	})
});

export type StudyTaskCreateInput = z.infer<typeof studyTaskCreateSchema>;
export type StudyTaskUpdateInput = z.infer<typeof studyTaskUpdateSchema>;
export type StudyScheduleCreateInput = z.infer<typeof studyScheduleCreateSchema>;
export type StudyScheduleUpdateInput = z.infer<typeof studyScheduleUpdateSchema>;
export type StudyEventCreateInput = z.infer<typeof studyEventCreateSchema>;
export type CalendarCreateInput = z.infer<typeof calendarCreateSchema>;
export type ResourceCreateInput = z.infer<typeof resourceCreateSchema>;
export type ResourceUpdateInput = z.infer<typeof resourceUpdateSchema>;
export type StickyNoteCreateInput = z.infer<typeof stickyNoteCreateSchema>;
export type StickyNoteUpdateInput = z.infer<typeof stickyNoteUpdateSchema>;
export type BrainBackupPayload = z.infer<typeof brainBackupSchema>;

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
