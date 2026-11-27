<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { getContext } from 'svelte';
	import { createVaultDoc, subscribeVaultEvents } from '$lib/client/api/vault';
	import { SETTINGS_CONTEXT_KEY, type SettingsState } from '$lib/client/state/SettingsState.svelte';
	import type {
		CalendarOverviewData,
		Classification,
		FlashcardDeckResponse,
		GrammarKanbanBoardData,
		LanguageResource,
		LanguageTypographyOverride,
		LanguageWithStats,
		StickyNote,
		VaultDocType,
		VaultDocumentSummary,
		VaultStatus,
		VocabularyItem,
		WorkspaceSection
	} from '$lib/shared/contracts';
	import { DEFAULT_GLOBAL_SETTINGS, resolveLanguageTypography } from '$lib/shared/typography';
	import FlashcardsRunner from './FlashcardsRunner.svelte';
	import GrammarCardsGallery from './GrammarCardsGallery.svelte';
	import GrammarKanbanBoard from './GrammarKanbanBoard.svelte';
	import LanguageFormModal from './LanguageFormModal.svelte';
	import LanguageSettingsPanel from './LanguageSettingsPanel.svelte';
	import MarkdownPreview, { type QuickAddSelection } from './MarkdownPreview.svelte';
	import QuickAddVocabModal from './QuickAddVocabModal.svelte';
	import ResourcesShelf from './ResourcesShelf.svelte';
	import StickyNoteCard from './StickyNoteCard.svelte';
	import StudyCalendarView from './StudyCalendarView.svelte';
	import TasksBoard from './TasksBoard.svelte';
	import VocabularyManager from './VocabularyManager.svelte';

	let {
		language,
		documents,
		grammarBoard,
		vocabularyItems,
		classifications,
		flashcardDeck,
		calendar,
		resources,
		stickyNotes,
		vaultStatus,
		languageOverride,
		isRemoteReadOnly = false,
		section = 'overview'
	}: {
		language: LanguageWithStats;
		documents: VaultDocumentSummary[];
		grammarBoard: GrammarKanbanBoardData;
		vocabularyItems: VocabularyItem[];
		classifications: Classification[];
		flashcardDeck: FlashcardDeckResponse;
		calendar: CalendarOverviewData;
		resources: LanguageResource[];
		stickyNotes: StickyNote[];
		vaultStatus: VaultStatus;
		languageOverride?: LanguageTypographyOverride | null;
		isRemoteReadOnly?: boolean;
		section?: WorkspaceSection | 'overview';
	} = $props();

	const settingsState = getContext<SettingsState | undefined>(SETTINGS_CONTEXT_KEY);
	const typography = $derived(
		resolveLanguageTypography(settingsState?.current ?? DEFAULT_GLOBAL_SETTINGS, language.slug, languageOverride)
	);

	const navSections: { id: WorkspaceSection; label: string }[] = [
		{ id: 'grammar', label: 'Grammar' },
		{ id: 'notes', label: 'Notes & Writing' },
		{ id: 'vocabulary', label: 'Vocabulary' },
		{ id: 'idioms', label: 'Idioms' },
		{ id: 'flashcards', label: 'Flashcards' },
		{ id: 'plan', label: 'Plan' },
		{ id: 'tasks', label: 'Tasks' },
		{ id: 'calendar', label: 'Calendar' },
		{ id: 'resources', label: 'Resources' },
		{ id: 'settings', label: 'Settings' }
	];

	const noteFilters: { id: 'all' | 'note' | 'reading' | 'essay' | 'thought'; label: string }[] = [
		{ id: 'all', label: 'All files' },
		{ id: 'note', label: 'Notes' },
		{ id: 'reading', label: 'Reading' },
		{ id: 'essay', label: 'Essays' },
		{ id: 'thought', label: 'Thoughts' }
	];

	const grammarDocs = $derived(documents.filter((doc) => doc.docType === 'grammar'));
	const writingDocs = $derived(documents.filter((doc) => doc.docType !== 'grammar'));

	let noteFilter = $state<'all' | 'note' | 'reading' | 'essay' | 'thought'>('all');
	const filteredWritingDocs = $derived(
		noteFilter === 'all' ? writingDocs : writingDocs.filter((doc) => doc.docType === noteFilter)
	);

	let selectedDocId = $state<string | null>(null);
	let quickAddSelection = $state<QuickAddSelection | null>(null);
	let showEditLanguage = $state(false);
	let showCreateDoc = $state(false);
	let newDocTitle = $state('');
	let newDocType = $state<VaultDocType>('note');
	let newDocLevel = $state('');
	let creatingDoc = $state(false);
	let createError = $state<string | null>(null);

	function coverAccent(coverImageUrl: string | null): string {
		if (!coverImageUrl) return 'lavender';
		return coverImageUrl.startsWith('preset:') ? coverImageUrl.slice(7) : 'lavender';
	}

	const headerAccent = $derived(coverAccent(language.coverImageUrl));

	$effect(() => {
		const visibleList =
			section === 'grammar' || section === 'plan' ? grammarDocs : section === 'notes' ? filteredWritingDocs : [];
		const requestedDocId = page.url.searchParams.get('doc');
		if (visibleList.length === 0) {
			selectedDocId = null;
		} else if (requestedDocId && visibleList.some((doc) => doc.id === requestedDocId)) {
			selectedDocId = requestedDocId;
		} else if (!selectedDocId || !visibleList.some((doc) => doc.id === selectedDocId)) {
			selectedDocId = visibleList[0]?.id ?? null;
		}
	});

	$effect(() => {
		const unsubscribe = subscribeVaultEvents((event) => {
			if (event.type === 'reindex' || !event.languageId || event.languageId === language.id) {
				void invalidateAll();
			}
		});
		return unsubscribe;
	});

	function openCreateModal(defaultType: VaultDocType): void {
		newDocType = defaultType;
		newDocTitle = '';
		newDocLevel = language.cefrLevel;
		createError = null;
		showCreateDoc = true;
	}

	async function handleCreateDoc(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!newDocTitle.trim() || creatingDoc) return;
		creatingDoc = true;
		createError = null;
		try {
			const created = await createVaultDoc({
				languageSlug: language.slug,
				docType: newDocType,
				title: newDocTitle.trim(),
				level: newDocType === 'grammar' ? newDocLevel.trim() || language.cefrLevel : null
			});
			showCreateDoc = false;
			await invalidateAll();
			selectedDocId = created.id;
		} catch (err) {
			createError = err instanceof Error ? err.message : 'Unable to create Markdown file.';
		} finally {
			creatingDoc = false;
		}
	}

	async function handleLanguageSaved(): Promise<void> {
		showEditLanguage = false;
		await invalidateAll();
	}

	async function handleLanguageDeleted(): Promise<void> {
		showEditLanguage = false;
		await goto('/languages');
	}
</script>

<main
	class="language-workspace lang-content"
	data-script={typography.script}
	style={`--lang-font-family: ${typography.fontStack}; --lang-font-size: ${typography.fontSizePx}px; --lang-font-weight: ${typography.fontWeight}; --lang-line-height: ${typography.lineHeight};`}
>
	<a class="back-link" href="/languages">← All languages</a>
	<header
		class="language-header"
		class:rose={headerAccent === 'rose'}
		class:sage={headerAccent === 'sage'}
		class:cobalt={headerAccent === 'cobalt'}
		class:peach={headerAccent === 'peach'}
	>
		<div>
			<p class="eyebrow">
				{language.cefrLevel} workspace{#if language.flagCode} · {language.flagCode}{/if}{#if language.isArchived} · Archived{/if}
			</p>
			<h1>{language.name}</h1>
			<p class="language-native" dir="auto">
				{language.nativeName || language.slug}
				{#if language.dictionaryUrl}
					· <a href={language.dictionaryUrl} target="_blank" rel="noopener noreferrer">Dictionary ↗</a>
				{/if}
			</p>
		</div>
		<div class="language-stat"><strong>{language.grammarCount}</strong><span>grammar</span></div>
		<div class="language-stat"><strong>{language.noteCount}</strong><span>notes</span></div>
		<div class="language-stat"><strong>{language.vocabCount}</strong><span>words</span></div>
		<div class="language-stat"><strong>{language.dueCount}</strong><span>due</span></div>
		{#if !isRemoteReadOnly}
			<button type="button" class="secondary-button" onclick={() => (showEditLanguage = true)}>Edit</button>
		{/if}
	</header>

	<nav class="workspace-nav" aria-label={`${language.name} workspace navigation`}>
		<a class:active={section === 'overview'} href={`/languages/${language.slug}`}>Overview</a>
		{#each navSections as item}
			<a class:active={section === item.id} href={`/languages/${language.slug}/${item.id}`}>{item.label}</a>
		{/each}
	</nav>

	<section class="workspace-content">
		{#if section === 'overview'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Home</p>
					<h2>Your {language.name} desk</h2>
				</div>
				{#if !isRemoteReadOnly && vaultStatus.isAccessible}
					<button type="button" class="button" onclick={() => openCreateModal('grammar')}>New grammar lesson</button>
				{/if}
			</div>

			<div class="overview-grid">
				<article class="panel study-focus">
					<p class="eyebrow">Obsidian Vault</p>
					{#if vaultStatus.isAccessible}
						<h3>{grammarDocs[0]?.title ?? 'Ready for your first lesson'}</h3>
						<p>
							{grammarDocs.length} grammar lessons and {writingDocs.length} notes/writing files indexed directly from
							<code>{vaultStatus.vaultRootPath}</code>.
						</p>
						<a href={`/languages/${language.slug}/grammar`}>Open grammar notebook →</a>
					{:else}
						<h3>Connect your Obsidian vault</h3>
						<p>Set your Obsidian folder in Settings to read, index, and quick-edit {language.name} Markdown lessons.</p>
						<a href="/settings">Open vault settings →</a>
					{/if}
				</article>

				<article class="panel">
					<p class="eyebrow">Recent Markdown Files</p>
					{#if documents.length === 0}
						<p>No Markdown files indexed for {language.name} yet.</p>
					{:else}
						<div class="quick-links">
							{#each documents.slice(0, 5) as item}
								<a href={`/languages/${language.slug}/${item.docType === 'grammar' ? 'grammar' : 'notes'}`}>
									<span dir="auto" style="color: var(--text-primary); font-family: var(--lang-font-family); font-size: 13px;">{item.title}</span>
									<span>{item.docType}</span>
								</a>
							{/each}
						</div>
					{/if}
				</article>

				<article class="panel">
					<p class="eyebrow">Quick links</p>
					<div class="quick-links">
						<a href={`/languages/${language.slug}/grammar`}>Grammar <span>{language.grammarCount} lessons</span></a>
						<a href={`/languages/${language.slug}/plan`}>Plan <span>5-stage board</span></a>
						<a href={`/languages/${language.slug}/notes`}>Notes & Writing <span>{language.noteCount} files</span></a>
						<a href={`/languages/${language.slug}/vocabulary`}>Vocabulary <span>{language.vocabCount} items</span></a>
						<a href={`/languages/${language.slug}/flashcards`}>Flashcards <span>{language.dueCount} due</span></a>
					</div>
				</article>
			</div>

			<div style="margin-top: 24px;">
				<StickyNoteCard
					languageSlug={language.slug}
					notes={stickyNotes}
					{isRemoteReadOnly}
					onChanged={() => void invalidateAll()}
				/>
			</div>

		{:else if section === 'grammar'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Obsidian Vault · Lesson Cards</p>
					<h2>Grammar notebook</h2>
				</div>
				{#if !isRemoteReadOnly && vaultStatus.isAccessible}
					<button type="button" class="button" onclick={() => openCreateModal('grammar')}>New lesson</button>
				{/if}
			</div>

			{#if !vaultStatus.isAccessible}
				<div class="empty-panel">
					<p>Connect your Obsidian vault folder in Settings to browse and edit real Markdown grammar lessons.</p>
					<a class="button" href="/settings">Connect vault</a>
				</div>
			{:else}
				<GrammarCardsGallery
					board={grammarBoard}
					languageSlug={language.slug}
					{selectedDocId}
					{isRemoteReadOnly}
					onSelect={(docId) => (selectedDocId = docId)}
					onNewLesson={() => openCreateModal('grammar')}
				/>

				{#if selectedDocId}
					<div style="margin-top: 22px;">
						<MarkdownPreview
							documentId={selectedDocId}
							{isRemoteReadOnly}
							onDocumentUpdated={() => void invalidateAll()}
							onCopyCreated={(copy) => {
								selectedDocId = copy.id;
								void invalidateAll();
							}}
							onQuickAdd={(selection) => (quickAddSelection = selection)}
						/>
					</div>
				{/if}
			{/if}

		{:else if section === 'plan'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Five-Stage Roadmap · Synced with Obsidian YAML</p>
					<h2>Study plan</h2>
				</div>
				<div class="header-actions">
					<a class="secondary-button" href={`/languages/${language.slug}/grammar`}>Open Grammar Cards</a>
					{#if !isRemoteReadOnly && vaultStatus.isAccessible}
						<button type="button" class="button" onclick={() => openCreateModal('grammar')}>New lesson</button>
					{/if}
				</div>
			</div>

			{#if !vaultStatus.isAccessible}
				<div class="empty-panel">
					<p>Connect your Obsidian vault folder in Settings to track and update your five-stage lesson roadmap.</p>
					<a class="button" href="/settings">Connect vault</a>
				</div>
			{:else}
				<GrammarKanbanBoard
					board={grammarBoard}
					languageSlug={language.slug}
					{selectedDocId}
					{isRemoteReadOnly}
					onSelect={(docId) => (selectedDocId = docId)}
					onBoardChanged={() => void invalidateAll()}
				/>

				{#if selectedDocId}
					<div style="margin-top: 20px;">
						<MarkdownPreview
							documentId={selectedDocId}
							{isRemoteReadOnly}
							onDocumentUpdated={() => void invalidateAll()}
							onCopyCreated={(copy) => {
								selectedDocId = copy.id;
								void invalidateAll();
							}}
							onQuickAdd={(selection) => (quickAddSelection = selection)}
						/>
					</div>
				{/if}
			{/if}

		{:else if section === 'notes'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Obsidian Vault · Notes, Reading, Essays & Thoughts</p>
					<h2>Notes & Writing</h2>
				</div>
				{#if !isRemoteReadOnly && vaultStatus.isAccessible}
					<button
						type="button"
						class="button"
						onclick={() => openCreateModal(noteFilter === 'all' ? 'note' : noteFilter)}
					>
						New Markdown file
					</button>
				{/if}
			</div>

			{#if !vaultStatus.isAccessible}
				<div class="empty-panel">
					<p>Connect your Obsidian vault folder in Settings to read and quick-edit Notes, Reading texts, Essays, and Thoughts.</p>
					<a class="button" href="/settings">Connect vault</a>
				</div>
			{:else}
				<div class="swatch-row" style="margin-bottom: 18px;">
					{#each noteFilters as filter}
						<button
							type="button"
							class="swatch-button"
							class:selected={noteFilter === filter.id}
							onclick={() => (noteFilter = filter.id)}
						>
							{filter.label}
						</button>
					{/each}
				</div>

				{#if filteredWritingDocs.length === 0}
					<div class="empty-panel">
						<p>No Markdown files in this category yet. Create one here or add a `.md` file inside Obsidian.</p>
					</div>
				{:else}
					<div class="vault-split">
						<aside class="vault-list" aria-label="Markdown files">
							{#each filteredWritingDocs as item}
								<button
									type="button"
									class="vault-list-item"
									class:active={selectedDocId === item.id}
									onclick={() => (selectedDocId = item.id)}
								>
									<span class="vault-item-meta">{item.docType}{item.isLocked ? ' · Locked' : ''}</span>
									<strong dir="auto">{item.title}</strong>
									<small>{item.relativePath}</small>
								</button>
							{/each}
						</aside>

						<div>
							{#if selectedDocId}
								<MarkdownPreview
									documentId={selectedDocId}
									{isRemoteReadOnly}
									onDocumentUpdated={() => void invalidateAll()}
									onCopyCreated={(copy) => {
										selectedDocId = copy.id;
										void invalidateAll();
									}}
									onQuickAdd={(selection) => (quickAddSelection = selection)}
								/>
							{/if}
						</div>
					</div>
				{/if}
			{/if}

		{:else if section === 'vocabulary' || section === 'idioms'}
			<div class="content-title">
				<div>
					<p class="eyebrow">
						SQLite single source of truth · Portable CSV & Markdown
					</p>
					<h2>{section === 'idioms' ? 'Idioms & Expressions' : 'Vocabulary Database'}</h2>
				</div>
			</div>

			<VocabularyManager
				{language}
				itemType={section === 'idioms' ? 'idiom' : 'word'}
				items={vocabularyItems}
				{classifications}
				{isRemoteReadOnly}
				onChanged={() => void invalidateAll()}
			/>

		{:else if section === 'flashcards'}
			<div class="content-title">
				<div>
					<p class="eyebrow">FSRS Spaced Repetition · Keyboard-First</p>
					<h2>Flashcards</h2>
				</div>
			</div>

			{#key language.slug}
				<FlashcardsRunner
					{language}
					initialDeck={flashcardDeck}
					{isRemoteReadOnly}
					onReviewed={() => void invalidateAll()}
				/>
			{/key}

		{:else if section === 'tasks'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Daily Action List & Reminders</p>
					<h2>{language.name} study tasks</h2>
				</div>
			</div>

			<TasksBoard
				languageSlug={language.slug}
				tasks={calendar.tasks}
				{isRemoteReadOnly}
				onChanged={() => void invalidateAll()}
			/>

		{:else if section === 'calendar'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Routines & Study Sessions</p>
					<h2>{language.name} study calendar</h2>
				</div>
			</div>

			<StudyCalendarView
				languageSlug={language.slug}
				{calendar}
				{isRemoteReadOnly}
				onChanged={() => void invalidateAll()}
			/>

		{:else if section === 'resources'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Curated Shelf · YouTube, Tools & Culture</p>
					<h2>{language.name} resources</h2>
				</div>
			</div>

			<ResourcesShelf
				{language}
				{resources}
				{isRemoteReadOnly}
				onChanged={() => void invalidateAll()}
			/>

		{:else if section === 'settings'}
			<div class="content-title">
				<div>
					<p class="eyebrow">Per-Language Customization</p>
					<h2>{language.name} settings</h2>
				</div>
			</div>

			{#key language.slug}
				<LanguageSettingsPanel
					{language}
					{languageOverride}
					{isRemoteReadOnly}
					onChanged={() => void invalidateAll()}
				/>
			{/key}
		{/if}
	</section>
</main>

{#if quickAddSelection}
	<QuickAddVocabModal
		{language}
		{classifications}
		initialTerm={quickAddSelection.term}
		sourceDocumentId={quickAddSelection.documentId}
		sourceExcerpt={quickAddSelection.excerpt}
		onSaved={() => {
			quickAddSelection = null;
			void invalidateAll();
		}}
		onClose={() => (quickAddSelection = null)}
	/>
{/if}

{#if showEditLanguage}
	<LanguageFormModal
		mode="edit"
		initial={language}
		onSaved={handleLanguageSaved}
		onDeleted={handleLanguageDeleted}
		onClose={() => (showEditLanguage = false)}
	/>
{/if}

{#if showCreateDoc}
	<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="new-doc-title">
		<div class="modal-card">
			<p class="eyebrow">Create Obsidian Markdown File</p>
			<h2 id="new-doc-title">New {language.name} document</h2>
			{#if createError}
				<div class="status-banner error" role="alert">{createError}</div>
			{/if}
			<form class="form-stack" onsubmit={handleCreateDoc}>
				<label class="field">
					<span>Title</span>
					<input type="text" dir="auto" required placeholder="01 Russian Alphabet" bind:value={newDocTitle} />
				</label>
				<div class="form-row-2">
					<label class="field">
						<span>Folder Category</span>
						<select bind:value={newDocType}>
							<option value="grammar">Grammar</option>
							<option value="note">Notes</option>
							<option value="reading">Reading</option>
							<option value="essay">Writing / Essays</option>
							<option value="thought">Writing / Thoughts</option>
						</select>
					</label>
					{#if newDocType === 'grammar'}
						<label class="field">
							<span>CEFR Level</span>
							<input type="text" placeholder="A1" bind:value={newDocLevel} />
						</label>
					{/if}
				</div>
				<div class="modal-actions">
					<button type="button" class="secondary-button" disabled={creatingDoc} onclick={() => (showCreateDoc = false)}>
						Cancel
					</button>
					<button type="submit" class="button" disabled={creatingDoc}>
						{creatingDoc ? 'Creating...' : 'Create .md File'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
