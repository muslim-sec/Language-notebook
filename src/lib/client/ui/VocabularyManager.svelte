<script lang="ts">
	import {
		commitVocabularyImport,
		createClassification,
		createVocabularyItem,
		deleteVocabularyItem,
		previewVocabularyImport,
		updateVocabularyItem,
		uploadVocabularyAudio
	} from '$lib/client/api/vocabulary';
	import type {
		Classification,
		Language,
		VocabImportPreviewItem,
		VocabImportResolutionAction,
		VocabularyItem,
		VocabularyItemType
	} from '$lib/shared/contracts';
	import { getVocabMetadataFields } from '$lib/shared/vocabPresets';
	import AudioPlayButton from './AudioPlayButton.svelte';

	let {
		language,
		itemType,
		items,
		classifications,
		isRemoteReadOnly = false,
		onChanged
	}: {
		language: Language;
		itemType: VocabularyItemType;
		items: VocabularyItem[];
		classifications: Classification[];
		isRemoteReadOnly?: boolean;
		onChanged: () => void;
	} = $props();

	const metadataFields = $derived(getVocabMetadataFields(language.slug, language.vocabSchemaJson));
	const classMap = $derived(new Map(classifications.map((c) => [c.id, c])));

	let search = $state('');
	let classFilter = $state('');
	let levelFilter = $state('');

	const filteredItems = $derived(
		items.filter((item) => {
			if (item.itemType !== itemType) return false;
			if (classFilter && item.classificationId !== classFilter) return false;
			if (levelFilter && item.cefrLevel !== levelFilter) return false;
			if (search.trim()) {
				const q = search.trim().toLowerCase();
				const hit =
					item.term.toLowerCase().includes(q) ||
					item.meaning.toLowerCase().includes(q) ||
					(item.phonetic?.toLowerCase().includes(q) ?? false) ||
					(item.exampleSentence?.toLowerCase().includes(q) ?? false);
				if (!hit) return false;
			}
			return true;
		})
	);

	const levels = $derived([...new Set(items.map((i) => i.cefrLevel).filter((v): v is string => Boolean(v)))].sort());

	// Add / Edit modal state
	let showEditor = $state(false);
	let editingItem = $state<VocabularyItem | null>(null);
	let formTerm = $state('');
	let formMeaning = $state('');
	let formPhonetic = $state('');
	let formExample = $state('');
	let formExampleTrans = $state('');
	let formLevel = $state('');
	let formPos = $state('');
	let formClassId = $state('');
	let formAudioPath = $state<string | null>(null);
	let formTagsText = $state('');
	let formNotes = $state('');
	let formMetadata = $state<Record<string, string>>({});
	let saving = $state(false);
	let audioUploading = $state(false);
	let error = $state<string | null>(null);

	// Classification quick add
	let newClassName = $state('');
	let creatingClass = $state(false);

	// Import modal state
	let showImport = $state(false);
	let importFormat = $state<'md' | 'csv'>('md');
	let importContent = $state('');
	let importPreview = $state<VocabImportPreviewItem[] | null>(null);
	let importResolutions = $state<Record<string, VocabImportResolutionAction>>({});
	let importNotice = $state<string | null>(null);
	let importBusy = $state(false);

	function openCreate(): void {
		editingItem = null;
		formTerm = '';
		formMeaning = '';
		formPhonetic = '';
		formExample = '';
		formExampleTrans = '';
		formLevel = language.cefrLevel;
		formPos = itemType === 'idiom' ? 'idiom' : '';
		formClassId = '';
		formAudioPath = null;
		formTagsText = '';
		formNotes = '';
		formMetadata = {};
		error = null;
		showEditor = true;
	}

	function openEdit(item: VocabularyItem): void {
		editingItem = item;
		formTerm = item.term;
		formMeaning = item.meaning;
		formPhonetic = item.phonetic ?? '';
		formExample = item.exampleSentence ?? '';
		formExampleTrans = item.exampleTranslation ?? '';
		formLevel = item.cefrLevel ?? language.cefrLevel;
		formPos = item.partOfSpeech ?? '';
		formClassId = item.classificationId ?? '';
		formAudioPath = item.audioPath;
		formTagsText = item.tags.join(', ');
		formNotes = item.notes ?? '';
		formMetadata = { ...item.metadata };
		error = null;
		showEditor = true;
	}

	async function handleAudioUpload(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		audioUploading = true;
		error = null;
		try {
			formAudioPath = await uploadVocabularyAudio(language.slug, file);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to upload audio clip.';
		} finally {
			audioUploading = false;
		}
	}

	async function handleSaveItem(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (saving) return;
		saving = true;
		error = null;
		try {
			const cleanMetadata: Record<string, string> = {};
			for (const [k, v] of Object.entries(formMetadata)) {
				if (v.trim()) cleanMetadata[k] = v.trim();
			}
			const tags = formTagsText
				.split(',')
				.map((t) => t.trim())
				.filter(Boolean);

			if (editingItem) {
				await updateVocabularyItem(editingItem.id, {
					itemType,
					term: formTerm.trim(),
					meaning: formMeaning.trim(),
					phonetic: formPhonetic.trim() || null,
					exampleSentence: formExample.trim() || null,
					exampleTranslation: formExampleTrans.trim() || null,
					cefrLevel: formLevel.trim() || null,
					partOfSpeech: formPos.trim() || null,
					classificationId: formClassId || null,
					audioPath: formAudioPath,
					metadata: cleanMetadata,
					tags,
					notes: formNotes.trim() || null
				});
			} else {
				await createVocabularyItem({
					languageSlug: language.slug,
					itemType,
					term: formTerm.trim(),
					meaning: formMeaning.trim(),
					phonetic: formPhonetic.trim() || null,
					exampleSentence: formExample.trim() || null,
					exampleTranslation: formExampleTrans.trim() || null,
					cefrLevel: formLevel.trim() || language.cefrLevel,
					partOfSpeech: formPos.trim() || null,
					classificationId: formClassId || null,
					audioPath: formAudioPath,
					metadata: cleanMetadata,
					tags,
					notes: formNotes.trim() || null,
					isFavorite: false,
					createFlashcard: true
				});
			}
			showEditor = false;
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to save entry.';
		} finally {
			saving = false;
		}
	}

	async function handleAddClassification(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!newClassName.trim() || creatingClass) return;
		creatingClass = true;
		try {
			await createClassification({ languageSlug: language.slug, name: newClassName.trim(), colorToken: 'sage' });
			newClassName = '';
			onChanged();
		} finally {
			creatingClass = false;
		}
	}

	async function handleDelete(item: VocabularyItem): Promise<void> {
		if (isRemoteReadOnly) return;
		if (typeof window !== 'undefined' && !window.confirm(`Delete "${item.term}"?`)) return;
		await deleteVocabularyItem(item.id);
		onChanged();
	}

	async function handleToggleFavorite(item: VocabularyItem): Promise<void> {
		if (isRemoteReadOnly) return;
		await updateVocabularyItem(item.id, { isFavorite: !item.isFavorite });
		onChanged();
	}

	async function handlePreviewImport(): Promise<void> {
		if (!importContent.trim() || importBusy) return;
		importBusy = true;
		error = null;
		importNotice = null;
		try {
			const preview = await previewVocabularyImport(language.slug, importFormat, importContent);
			importPreview = preview;
			const nextRes: Record<string, VocabImportResolutionAction> = {};
			for (const entry of preview) {
				nextRes[String(entry.index)] =
					entry.status === 'new' ? 'create' : entry.status === 'unchanged' ? 'skip' : 'keep_local';
			}
			importResolutions = nextRes;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to preview import.';
		} finally {
			importBusy = false;
		}
	}

	async function handleCommitImport(): Promise<void> {
		if (!importPreview || importBusy) return;
		importBusy = true;
		error = null;
		try {
			const summary = await commitVocabularyImport(language.slug, importFormat, importContent, importResolutions);
			importNotice = `Imported: ${summary.created} created, ${summary.updated} updated, ${summary.skipped} skipped.`;
			importPreview = null;
			importContent = '';
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to commit import.';
		} finally {
			importBusy = false;
		}
	}
</script>

<div class="content-title">
	<div>
		<p class="eyebrow">{itemType === 'word' ? 'SQLite Vocabulary Notebook' : 'Expressions & Idioms'}</p>
		<h2>{itemType === 'word' ? 'Vocabulary' : 'Idioms'}</h2>
	</div>
	<div class="header-actions">
		<a class="secondary-button" href={`/api/vocabulary/export?language=${encodeURIComponent(language.slug)}&format=md`}>
			Export .md
		</a>
		<a class="secondary-button" href={`/api/vocabulary/export?language=${encodeURIComponent(language.slug)}&format=csv`}>
			Export .csv
		</a>
		{#if !isRemoteReadOnly}
			<button
				type="button"
				class="secondary-button"
				onclick={() => {
					showImport = true;
					importPreview = null;
					importNotice = null;
				}}
			>
				Import
			</button>
			<button type="button" class="button" onclick={openCreate}>
				Add {itemType === 'word' ? 'word' : 'idiom'}
			</button>
		{/if}
	</div>
</div>

<div class="vocab-toolbar">
	<div class="filter-bar">
		<input type="search" placeholder={`Search ${itemType === 'word' ? 'words' : 'idioms'}...`} bind:value={search} />
		<select aria-label="Filter by classification" bind:value={classFilter}>
			<option value="">All classifications</option>
			{#each classifications as cls}
				<option value={cls.id}>{cls.name}</option>
			{/each}
		</select>
		<select aria-label="Filter by CEFR level" bind:value={levelFilter}>
			<option value="">All levels</option>
			{#each levels as level}
				<option value={level}>{level}</option>
			{/each}
		</select>
	</div>

	{#if !isRemoteReadOnly}
		<form class="inline-class-form" onsubmit={handleAddClassification}>
			<input type="text" placeholder="New classification..." bind:value={newClassName} />
			<button type="submit" class="secondary-button" disabled={creatingClass || !newClassName.trim()}>Add category</button>
		</form>
	{/if}
</div>

{#if filteredItems.length === 0}
	<div class="empty-panel">
		<p>
			No {itemType === 'word' ? 'vocabulary words' : 'idioms'} saved yet. Add one manually, import a Markdown/CSV table,
			or select any word inside a Markdown lesson preview to Quick-Add it here.
		</p>
	</div>
{:else}
	<div class="table-panel">
		<table>
			<thead>
				<tr>
					<th>{itemType === 'word' ? 'Word' : 'Expression'}</th>
					<th>Meaning</th>
					<th>Audio & Phonetic</th>
					<th>Example / Metadata</th>
					<th>Category</th>
					{#if !isRemoteReadOnly}<th>Actions</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each filteredItems as item}
					<tr>
						<td dir="auto">
							<strong class="vocab-term">{item.term}</strong>
							{#if item.cefrLevel}<span class="mini-tag" style="margin-inline-start: 6px;">{item.cefrLevel}</span>{/if}
						</td>
						<td dir="auto">{item.meaning}</td>
						<td>
							<div class="audio-cell">
								<AudioPlayButton text={item.term} speechLang={language.speechLang} audioPath={item.audioPath} />
								{#if item.phonetic}<span class="phonetic">{item.phonetic}</span>{/if}
							</div>
						</td>
						<td>
							{#if item.exampleSentence}
								<p class="vocab-example" dir="auto">{item.exampleSentence}</p>
							{/if}
							{#if Object.keys(item.metadata).length > 0}
								<div class="card-tag-row">
									{#each Object.entries(item.metadata) as [k, v]}
										<span class="mini-tag">{k}: {v}</span>
									{/each}
								</div>
							{/if}
						</td>
						<td>
							{#if item.classificationId && classMap.has(item.classificationId)}
								<span class="tag">{classMap.get(item.classificationId)?.name}</span>
							{:else}
								<span class="quiet-label">—</span>
							{/if}
						</td>
						{#if !isRemoteReadOnly}
							<td>
								<div class="row-actions">
									<button type="button" class="text-button" onclick={() => handleToggleFavorite(item)}>
										{item.isFavorite ? 'Pinned' : 'Pin'}
									</button>
									<button type="button" class="text-button" onclick={() => openEdit(item)}>Edit</button>
									<button type="button" class="text-button" onclick={() => handleDelete(item)}>Delete</button>
								</div>
							</td>
						{/if}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

{#if showEditor}
	<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="vocab-editor-title">
		<div class="modal-card">
			<p class="eyebrow">{language.name} · {itemType === 'word' ? 'Vocabulary Entry' : 'Idiom Entry'}</p>
			<h2 id="vocab-editor-title">{editingItem ? `Edit "${editingItem.term}"` : `New ${itemType}`}</h2>

			{#if error}
				<div class="status-banner error" role="alert">{error}</div>
			{/if}

			<form class="form-stack" onsubmit={handleSaveItem}>
				<div class="form-row-2">
					<label class="field">
						<span>{itemType === 'word' ? 'Word' : 'Idiom / Phrase'}</span>
						<input type="text" dir="auto" required bind:value={formTerm} />
					</label>
					<label class="field">
						<span>Meaning</span>
						<input type="text" dir="auto" required bind:value={formMeaning} />
					</label>
				</div>

				<div class="form-row-2">
					<label class="field">
						<span>Phonetic / Transliteration</span>
						<input type="text" bind:value={formPhonetic} />
					</label>
					<label class="field">
						<span>CEFR / Level</span>
						<input type="text" bind:value={formLevel} />
					</label>
				</div>

				<div class="form-row-2">
					<label class="field">
						<span>Classification</span>
						<select bind:value={formClassId}>
							<option value="">Uncategorized</option>
							{#each classifications as cls}
								<option value={cls.id}>{cls.name}</option>
							{/each}
						</select>
					</label>
					<label class="field">
						<span>Part of Speech</span>
						<input type="text" placeholder="noun / verb / idiom" bind:value={formPos} />
					</label>
				</div>

				{#if metadataFields.length > 0}
					<div class="form-row-2">
						{#each metadataFields as field}
							<label class="field">
								<span>{field.label}</span>
								<input
									type="text"
									dir="auto"
									placeholder={field.placeholder}
									value={formMetadata[field.key] ?? ''}
									oninput={(e) => (formMetadata = { ...formMetadata, [field.key]: e.currentTarget.value })}
								/>
							</label>
						{/each}
					</div>
				{/if}

				<label class="field">
					<span>Example Sentence</span>
					<input type="text" dir="auto" bind:value={formExample} />
				</label>
				<label class="field">
					<span>Example Translation</span>
					<input type="text" dir="auto" bind:value={formExampleTrans} />
				</label>

				<div class="form-row-2">
					<label class="field">
						<span>Tags (comma-separated)</span>
						<input type="text" placeholder="food, daily" bind:value={formTagsText} />
					</label>
					<label class="field">
						<span>Attach Local Audio (.mp3/.wav/.ogg/.m4a)</span>
						<input type="file" accept=".mp3,.wav,.ogg,.m4a,audio/*" disabled={audioUploading} onchange={handleAudioUpload} />
					</label>
				</div>

				{#if formAudioPath}
					<p class="editor-hint">Attached audio: <code>{formAudioPath}</code></p>
				{/if}

				<label class="field">
					<span>Personal Notes</span>
					<input type="text" dir="auto" bind:value={formNotes} />
				</label>

				<div class="modal-actions">
					<button type="button" class="secondary-button" disabled={saving} onclick={() => (showEditor = false)}>
						Cancel
					</button>
					<button type="submit" class="button" disabled={saving || audioUploading}>
						{saving ? 'Saving...' : 'Save Entry'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

{#if showImport}
	<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="vocab-import-title">
		<div class="modal-card modal-wide">
			<p class="eyebrow">Conflict-Aware Vocabulary Import</p>
			<h2 id="vocab-import-title">Import Markdown table or CSV into {language.name}</h2>

			{#if error}
				<div class="status-banner error" role="alert">{error}</div>
			{/if}
			{#if importNotice}
				<div class="status-banner" role="status">{importNotice}</div>
			{/if}

			<div class="form-stack">
				<div class="swatch-row">
					<button type="button" class="swatch-button" class:selected={importFormat === 'md'} onclick={() => (importFormat = 'md')}>
						Markdown Table (.md)
					</button>
					<button type="button" class="swatch-button" class:selected={importFormat === 'csv'} onclick={() => (importFormat = 'csv')}>
						CSV (.csv)
					</button>
				</div>

				<label class="field">
					<span>Paste Exported Markdown or CSV Content</span>
					<textarea class="import-textarea" rows="7" bind:value={importContent}></textarea>
				</label>

				<div class="modal-actions">
					<button type="button" class="secondary-button" onclick={() => (showImport = false)}>Close</button>
					<button type="button" class="button" disabled={importBusy || !importContent.trim()} onclick={handlePreviewImport}>
						{importBusy ? 'Analyzing...' : 'Preview & Detect Conflicts'}
					</button>
				</div>

				{#if importPreview}
					<div class="table-panel">
						<table>
							<thead>
								<tr>
									<th>Term</th>
									<th>Imported Meaning</th>
									<th>Status</th>
									<th>Resolution</th>
								</tr>
							</thead>
							<tbody>
								{#each importPreview as row}
									<tr>
										<td dir="auto"><strong>{row.candidate.term}</strong></td>
										<td dir="auto">{row.candidate.meaning}</td>
										<td><span class="mini-tag">{row.status}</span></td>
										<td>
											<select
												value={importResolutions[String(row.index)] ?? 'skip'}
												onchange={(e) =>
													(importResolutions = {
														...importResolutions,
														[String(row.index)]: e.currentTarget.value as VocabImportResolutionAction
													})}
											>
												{#if row.status === 'new'}
													<option value="create">Create new</option>
													<option value="skip">Skip</option>
												{:else if row.status === 'unchanged'}
													<option value="skip">Unchanged (skip)</option>
												{:else}
													<option value="keep_local">Keep local ({row.existingItem?.meaning})</option>
													<option value="use_imported">Overwrite with imported</option>
													<option value="import_as_copy">Import as new copy</option>
												{/if}
											</select>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<div class="modal-actions">
						<button type="button" class="button" disabled={importBusy} onclick={handleCommitImport}>
							{importBusy ? 'Importing...' : 'Apply Resolutions'}
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}
