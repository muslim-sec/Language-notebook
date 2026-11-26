import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const timestamps = {
	createdAt: integer('created_at').notNull(),
	updatedAt: integer('updated_at').notNull()
};

export const languages = sqliteTable('languages', {
	id: text('id').primaryKey(),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	nativeName: text('native_name').notNull().default(''),
	flagCode: text('flag_code').notNull().default(''),
	coverImageUrl: text('cover_image_url'),
	cefrLevel: text('cefr_level').notNull().default('A1'),
	dictionaryUrl: text('dictionary_url'),
	speechLang: text('speech_lang').notNull().default('en-US'),
	vocabSchemaJson: text('vocab_schema_json').notNull().default('[]'),
	isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
	...timestamps
});

export const appSettings = sqliteTable('app_settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export const languageDisplaySettings = sqliteTable('language_display_settings', {
	languageId: text('language_id')
		.primaryKey()
		.references(() => languages.id, { onDelete: 'cascade' }),
	fontFamily: text('font_family'),
	fontSizePx: integer('font_size_px'),
	fontWeight: integer('font_weight'),
	lineHeight: text('line_height'),
	textDirection: text('text_direction').notNull().default('auto'),
	updatedAt: integer('updated_at').notNull()
});

export const classifications = sqliteTable(
	'classifications',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id')
			.notNull()
			.references(() => languages.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		colorToken: text('color_token').notNull().default('sage'),
		...timestamps
	},
	(table) => [uniqueIndex('idx_classifications_language_name').on(table.languageId, table.name)]
);

export const vaultDocuments = sqliteTable(
	'vault_documents',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id').references(() => languages.id, { onDelete: 'cascade' }),
		relativePath: text('relative_path').notNull().unique(),
		docType: text('doc_type').notNull(),
		title: text('title').notNull(),
		level: text('level'),
		kanbanStatus: text('kanban_status').notNull().default('not_started'),
		kanbanOrder: integer('kanban_order').notNull().default(0),
		tagsJson: text('tags_json').notNull().default('[]'),
		revisionDueAt: integer('revision_due_at'),
		lastRevisedAt: integer('last_revised_at'),
		isLocked: integer('is_locked', { mode: 'boolean' }).notNull().default(false),
		contentSha256: text('content_sha256').notNull(),
		fileMtimeMs: integer('file_mtime_ms').notNull(),
		indexedAt: integer('indexed_at').notNull()
	},
	(table) => [index('idx_vault_docs_lang_status').on(table.languageId, table.docType, table.kanbanStatus)]
);

export const vocabularyItems = sqliteTable(
	'vocabulary_items',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id')
			.notNull()
			.references(() => languages.id, { onDelete: 'cascade' }),
		classificationId: text('classification_id').references(() => classifications.id, { onDelete: 'set null' }),
		itemType: text('item_type').notNull().default('word'),
		term: text('term').notNull(),
		meaning: text('meaning').notNull(),
		phonetic: text('phonetic'),
		exampleSentence: text('example_sentence'),
		exampleTranslation: text('example_translation'),
		cefrLevel: text('cefr_level'),
		partOfSpeech: text('part_of_speech'),
		audioPath: text('audio_path'),
		sourceDocumentId: text('source_document_id').references(() => vaultDocuments.id, { onDelete: 'set null' }),
		sourceExcerpt: text('source_excerpt'),
		metadataJson: text('metadata_json').notNull().default('{}'),
		tagsJson: text('tags_json').notNull().default('[]'),
		notes: text('notes'),
		isFavorite: integer('is_favorite', { mode: 'boolean' }).notNull().default(false),
		deletedAt: integer('deleted_at'),
		...timestamps
	},
	(table) => [index('idx_vocab_lang_type').on(table.languageId, table.itemType, table.deletedAt)]
);

export const flashcards = sqliteTable(
	'flashcards',
	{
		id: text('id').primaryKey(),
		vocabularyId: text('vocabulary_id')
			.notNull()
			.references(() => vocabularyItems.id, { onDelete: 'cascade' }),
		languageId: text('language_id')
			.notNull()
			.references(() => languages.id, { onDelete: 'cascade' }),
		cardType: text('card_type').notNull().default('recognition'),
		state: integer('state').notNull().default(0),
		dueAt: integer('due_at').notNull(),
		stability: real('stability').notNull().default(0),
		difficulty: real('difficulty').notNull().default(0),
		elapsedDays: integer('elapsed_days').notNull().default(0),
		scheduledDays: integer('scheduled_days').notNull().default(0),
		learningSteps: integer('learning_steps').notNull().default(0),
		reps: integer('reps').notNull().default(0),
		lapses: integer('lapses').notNull().default(0),
		lastReviewAt: integer('last_review_at'),
		suspended: integer('suspended', { mode: 'boolean' }).notNull().default(false)
	},
	(table) => [index('idx_flashcards_due').on(table.languageId, table.suspended, table.dueAt)]
);

export const reviewLogs = sqliteTable(
	'review_logs',
	{
		id: text('id').primaryKey(),
		flashcardId: text('flashcard_id')
			.notNull()
			.references(() => flashcards.id, { onDelete: 'cascade' }),
		rating: integer('rating').notNull(),
		state: integer('state').notNull(),
		dueAt: integer('due_at').notNull(),
		stability: real('stability').notNull(),
		difficulty: real('difficulty').notNull(),
		elapsedDays: integer('elapsed_days').notNull(),
		lastElapsedDays: integer('last_elapsed_days').notNull(),
		scheduledDays: integer('scheduled_days').notNull(),
		reviewedAt: integer('reviewed_at').notNull()
	},
	(table) => [index('idx_review_logs_card_reviewed').on(table.flashcardId, table.reviewedAt)]
);

export const studySchedules = sqliteTable('study_schedules', {
	id: text('id').primaryKey(),
	languageId: text('language_id').references(() => languages.id, { onDelete: 'cascade' }),
	title: text('title').notNull(),
	activityType: text('activity_type').notNull(),
	ruleJson: text('rule_json').notNull(),
	startTimeHhmm: text('start_time_hhmm').notNull(),
	durationMinutes: integer('duration_minutes').notNull(),
	reminderEnabled: integer('reminder_enabled', { mode: 'boolean' }).notNull().default(false),
	isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
	...timestamps
});

export const studyEvents = sqliteTable(
	'study_events',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id').references(() => languages.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		startsAt: integer('starts_at').notNull(),
		durationMinutes: integer('duration_minutes').notNull(),
		notes: text('notes'),
		...timestamps
	},
	(table) => [index('idx_study_events_starts').on(table.languageId, table.startsAt)]
);

export const studyTasks = sqliteTable(
	'study_tasks',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id').references(() => languages.id, { onDelete: 'cascade' }),
		linkedDocumentId: text('linked_document_id').references(() => vaultDocuments.id, { onDelete: 'set null' }),
		scheduleId: text('schedule_id').references(() => studySchedules.id, { onDelete: 'set null' }),
		title: text('title').notNull(),
		estimatedMinutes: integer('estimated_minutes'),
		dueAt: integer('due_at'),
		remindAt: integer('remind_at'),
		snoozedUntil: integer('snoozed_until'),
		isCompleted: integer('is_completed', { mode: 'boolean' }).notNull().default(false),
		completedAt: integer('completed_at'),
		tagsJson: text('tags_json').notNull().default('[]'),
		...timestamps
	},
	(table) => [index('idx_tasks_due').on(table.isCompleted, table.dueAt)]
);

export const studySessions = sqliteTable(
	'study_sessions',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id').references(() => languages.id, { onDelete: 'cascade' }),
		taskId: text('task_id').references(() => studyTasks.id, { onDelete: 'set null' }),
		scheduleId: text('schedule_id').references(() => studySchedules.id, { onDelete: 'set null' }),
		activityType: text('activity_type').notNull(),
		startedAt: integer('started_at').notNull(),
		endedAt: integer('ended_at'),
		durationMinutes: integer('duration_minutes').notNull(),
		notes: text('notes'),
		createdAt: integer('created_at').notNull()
	},
	(table) => [index('idx_study_sessions_lang_started').on(table.languageId, table.startedAt)]
);

export const resources = sqliteTable(
	'resources',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id')
			.notNull()
			.references(() => languages.id, { onDelete: 'cascade' }),
		category: text('category').notNull(),
		title: text('title').notNull(),
		url: text('url').notNull(),
		tagsJson: text('tags_json').notNull().default('[]'),
		notes: text('notes'),
		createdAt: integer('created_at').notNull()
	},
	(table) => [index('idx_resources_lang_category').on(table.languageId, table.category)]
);

export const stickyNotes = sqliteTable(
	'sticky_notes',
	{
		id: text('id').primaryKey(),
		languageId: text('language_id').references(() => languages.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		body: text('body').notNull(),
		colorToken: text('color_token').notNull().default('sage'),
		sortOrder: integer('sort_order').notNull().default(0),
		isPinned: integer('is_pinned', { mode: 'boolean' }).notNull().default(false),
		updatedAt: integer('updated_at').notNull()
	},
	(table) => [index('idx_sticky_notes_lang_order').on(table.languageId, table.sortOrder)]
);

export const schema = {
	languages,
	appSettings,
	languageDisplaySettings,
	classifications,
	vaultDocuments,
	vocabularyItems,
	flashcards,
	reviewLogs,
	studySchedules,
	studyEvents,
	studyTasks,
	studySessions,
	resources,
	stickyNotes
};

export type LanguageTableRow = typeof languages.$inferSelect;
export type NewLanguageTableRow = typeof languages.$inferInsert;
export type AppSettingRow = typeof appSettings.$inferSelect;
export type LanguageDisplaySettingsRow = typeof languageDisplaySettings.$inferSelect;
export type VaultDocumentRow = typeof vaultDocuments.$inferSelect;
export type ClassificationRow = typeof classifications.$inferSelect;
export type VocabularyItemRow = typeof vocabularyItems.$inferSelect;
export type FlashcardRow = typeof flashcards.$inferSelect;
export type ReviewLogRow = typeof reviewLogs.$inferSelect;
export type StudyScheduleRow = typeof studySchedules.$inferSelect;
export type StudyEventRow = typeof studyEvents.$inferSelect;
export type StudyTaskRow = typeof studyTasks.$inferSelect;
export type StudySessionRow = typeof studySessions.$inferSelect;
export type ResourceRow = typeof resources.$inferSelect;
export type StickyNoteRow = typeof stickyNotes.$inferSelect;
