export type Theme = 'parchment' | 'cocoa-dark' | 'sepia';

export type AccentColor = 'rose' | 'sage' | 'peach' | 'lavender' | 'cobalt';

export type GlobalFont = 'monospace' | 'sans';

export type LanguageFontFamily = 'printed-sans' | 'monospace' | 'arabic-sans' | 'virgil';

export type TextDirection = 'auto' | 'ltr' | 'rtl';

export type ScriptFamily = 'cyrillic' | 'arabic' | 'latin';

export type VaultDocType = 'grammar' | 'note' | 'reading' | 'essay' | 'thought';

export type KanbanStatus = 'not_started' | 'in_progress' | 'done' | 'to_revise' | 'revised';

export type WorkspaceSection =
	| 'grammar'
	| 'vocabulary'
	| 'idioms'
	| 'flashcards'
	| 'plan'
	| 'tasks'
	| 'calendar'
	| 'notes'
	| 'resources'
	| 'settings';

export type GlobalAppearanceSettings = {
	theme: Theme;
	accent: AccentColor;
	globalFont: GlobalFont;
	decorativeHandwriting: boolean;
	fontSizePx: number;
	arabicFontSizePx: number;
	ruledPaper: boolean;
	lanReadOnly: boolean;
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

export type LanguageWithStats = Language & {
	grammarCount: number;
	noteCount: number;
	vocabCount: number;
	dueCount: number;
};

export type LanguageCoverPreset = {
	id: string;
	label: string;
	accent: AccentColor;
};

export const LANGUAGE_COVER_PRESETS: readonly LanguageCoverPreset[] = [
	{ id: 'preset:rose', label: 'Dusty Rose Linen', accent: 'rose' },
	{ id: 'preset:sage', label: 'Sage Herbarium', accent: 'sage' },
	{ id: 'preset:cobalt', label: 'Cobalt Ink', accent: 'cobalt' },
	{ id: 'preset:peach', label: 'Terracotta Paper', accent: 'peach' },
	{ id: 'preset:lavender', label: 'Lavender Slate', accent: 'lavender' }
];

export type VaultDocumentSummary = {
	id: string;
	languageId: string | null;
	relativePath: string;
	docType: VaultDocType;
	title: string;
	level: string | null;
	kanbanStatus: KanbanStatus;
	kanbanOrder: number;
	tags: string[];
	revisionDueAt: number | null;
	lastRevisedAt: number | null;
	isLocked: boolean;
	contentSha256: string;
	fileMtimeMs: number;
	indexedAt: number;
};

export type VaultDocumentDetail = VaultDocumentSummary & {
	rawContent: string;
	bodyMarkdown: string;
	renderedHtml: string;
};

export type GrammarKanbanCard = VaultDocumentSummary & {
	isOverdue: boolean;
	daysOverdue: number;
};

export type GrammarKanbanBoardData = {
	cards: GrammarKanbanCard[];
	availableLevels: string[];
	availableTags: string[];
	overdueCount: number;
};

export type Classification = {
	id: string;
	languageId: string;
	name: string;
	colorToken: AccentColor;
};

export type VocabularyItemType = 'word' | 'idiom';

export type VocabularyItem = {
	id: string;
	languageId: string;
	classificationId: string | null;
	itemType: VocabularyItemType;
	term: string;
	meaning: string;
	phonetic: string | null;
	exampleSentence: string | null;
	exampleTranslation: string | null;
	cefrLevel: string | null;
	partOfSpeech: string | null;
	audioPath: string | null;
	sourceDocumentId: string | null;
	sourceExcerpt: string | null;
	metadata: Record<string, string>;
	tags: string[];
	notes: string | null;
	isFavorite: boolean;
	createdAt: number;
	updatedAt: number;
};

export type VocabImportCandidate = {
	id?: string;
	itemType: VocabularyItemType;
	term: string;
	meaning: string;
	phonetic?: string | null;
	exampleSentence?: string | null;
	exampleTranslation?: string | null;
	cefrLevel?: string | null;
	partOfSpeech?: string | null;
	classificationName?: string | null;
	metadata: Record<string, string>;
	tags: string[];
	notes?: string | null;
};

export type VocabImportPreviewItem = {
	index: number;
	candidate: VocabImportCandidate;
	status: 'new' | 'unchanged' | 'conflict_id' | 'duplicate_term';
	existingItem?: VocabularyItem;
};

export type VocabImportResolutionAction = 'create' | 'keep_local' | 'use_imported' | 'import_as_copy' | 'skip';

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export type FlashcardStateCode = 0 | 1 | 2 | 3;

export type FlashcardQueueItem = {
	id: string;
	vocabularyId: string;
	languageId: string;
	languageSlug: string;
	speechLang: string;
	cardType: string;
	state: FlashcardStateCode;
	dueAt: number;
	stability: number;
	difficulty: number;
	elapsedDays: number;
	scheduledDays: number;
	learningSteps: number;
	reps: number;
	lapses: number;
	lastReviewAt: number | null;
	suspended: boolean;
	itemType: VocabularyItemType;
	term: string;
	meaning: string;
	phonetic: string | null;
	exampleSentence: string | null;
	exampleTranslation: string | null;
	cefrLevel: string | null;
	audioPath: string | null;
	metadata: Record<string, string>;
	tags: string[];
	intervalPreviews: Record<FlashcardRating, string>;
};

export type FlashcardDeckSummary = {
	dueCount: number;
	newCount: number;
	learningCount: number;
	reviewCount: number;
	totalCount: number;
	reviewedTodayCount: number;
	availableLevels: string[];
	availableTags: string[];
};

export type FlashcardDeckResponse = {
	cards: FlashcardQueueItem[];
	summary: FlashcardDeckSummary;
};

export type FlashcardReviewResult = {
	card: FlashcardQueueItem;
	reviewLogId: string;
	nextDueAt: number;
	scheduledDays: number;
	state: FlashcardStateCode;
};

export type SearchResultItem = {
	kind: 'document' | 'vocabulary';
	id: string;
	languageSlug: string;
	title: string;
	subtitle: string;
	snippet: string;
	href: string;
	badge: string;
};

export type StudyScheduleRule = {
	frequency: 'daily' | 'weekly';
	daysOfWeek: number[];
};

export type StudySchedule = {
	id: string;
	languageId: string | null;
	languageSlug: string | null;
	title: string;
	activityType: string;
	rule: StudyScheduleRule;
	startTimeHhmm: string;
	durationMinutes: number;
	reminderEnabled: boolean;
	isActive: boolean;
	createdAt: number;
	updatedAt: number;
};

export type StudyEvent = {
	id: string;
	languageId: string | null;
	languageSlug: string | null;
	title: string;
	startsAt: number;
	durationMinutes: number;
	notes: string | null;
	createdAt: number;
	updatedAt: number;
};

export type StudyTask = {
	id: string;
	languageId: string | null;
	languageSlug: string | null;
	linkedDocumentId: string | null;
	scheduleId: string | null;
	title: string;
	estimatedMinutes: number | null;
	dueAt: number | null;
	remindAt: number | null;
	snoozedUntil: number | null;
	isCompleted: boolean;
	completedAt: number | null;
	tags: string[];
	createdAt: number;
	updatedAt: number;
};

export type CalendarOccurrence = {
	id: string;
	kind: 'event' | 'schedule' | 'task';
	title: string;
	dateIso: string;
	timeLabel: string;
	languageSlug: string | null;
	completed?: boolean;
};

export type CalendarOverviewData = {
	tasks: StudyTask[];
	schedules: StudySchedule[];
	events: StudyEvent[];
	activeReminders: StudyTask[];
};

export type ResourceCategory = 'youtube' | 'tools' | 'culture';

export type LanguageResource = {
	id: string;
	languageId: string;
	category: ResourceCategory;
	title: string;
	url: string;
	tags: string[];
	notes: string | null;
	createdAt: number;
};

export type StickyNote = {
	id: string;
	languageId: string | null;
	title: string;
	body: string;
	colorToken: AccentColor;
	sortOrder: number;
	isPinned: boolean;
	updatedAt: number;
};

export type VaultStatus = {
	vaultRootPath: string | null;
	isConfigured: boolean;
	isAccessible: boolean;
	documentCount: number;
	error: string | null;
};

export type VaultConflictPayload = {
	code: 'VAULT_CONFLICT';
	message: string;
	diskContent: string;
	diskSha256: string;
	diskMtimeMs: number;
};

export type VaultSseEvent = {
	type: 'upsert' | 'delete' | 'reindex';
	documentId?: string;
	relativePath?: string;
	languageId?: string | null;
	timestamp: number;
};

export type ApiError = {
	code: string;
	message: string;
};
