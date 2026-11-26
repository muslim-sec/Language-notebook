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
	| 'tasks'
	| 'calendar'
	| 'notes'
	| 'resources';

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
