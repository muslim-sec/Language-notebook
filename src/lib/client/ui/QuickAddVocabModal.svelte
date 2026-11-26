<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { createVocabularyItem } from '$lib/client/api/vocabulary';
	import type { Classification, Language, VocabularyItem, VocabularyItemType } from '$lib/shared/contracts';
	import { getVocabMetadataFields } from '$lib/shared/vocabPresets';

	let {
		language,
		classifications = [],
		initialTerm,
		sourceDocumentId = null,
		sourceExcerpt = null,
		onSaved,
		onClose
	}: {
		language: Language;
		classifications?: Classification[];
		initialTerm: string;
		sourceDocumentId?: string | null;
		sourceExcerpt?: string | null;
		onSaved: (item: VocabularyItem) => void;
		onClose: () => void;
	} = $props();

	const seed = untrack(() => ({
		initialTerm,
		sourceExcerpt,
		cefrLevel: language.cefrLevel,
		slug: language.slug,
		schema: language.vocabSchemaJson
	}));

	const metadataFields = getVocabMetadataFields(seed.slug, seed.schema);
	let itemType = $state<VocabularyItemType>(seed.initialTerm.trim().includes(' ') ? 'idiom' : 'word');
	let term = $state(seed.initialTerm);
	let meaning = $state('');
	let phonetic = $state('');
	let exampleSentence = $state(seed.sourceExcerpt ?? '');
	let classificationId = $state('');
	let createFlashcard = $state(true);
	let metadata = $state<Record<string, string>>({});
	let saving = $state(false);
	let error = $state<string | null>(null);
	let meaningInput: HTMLInputElement | undefined;

	onMount(() => {
		meaningInput?.focus();
	});

	async function handleSubmit(event?: Event): Promise<void> {
		event?.preventDefault();
		if (!term.trim() || !meaning.trim() || saving) return;
		saving = true;
		error = null;
		try {
			const cleanMetadata: Record<string, string> = {};
			for (const [k, v] of Object.entries(metadata)) {
				if (v.trim()) cleanMetadata[k] = v.trim();
			}
			const saved = await createVocabularyItem({
				languageSlug: language.slug,
				itemType,
				term: term.trim(),
				meaning: meaning.trim(),
				phonetic: phonetic.trim() || null,
				exampleSentence: exampleSentence.trim() || null,
				cefrLevel: language.cefrLevel,
				classificationId: classificationId || null,
				sourceDocumentId,
				sourceExcerpt,
				metadata: cleanMetadata,
				tags: [],
				isFavorite: false,
				createFlashcard
			});
			onSaved(saved);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to save vocabulary item.';
		} finally {
			saving = false;
		}
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			event.preventDefault();
			onClose();
		} else if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
			event.preventDefault();
			void handleSubmit();
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="modal-backdrop"
	role="dialog"
	aria-modal="true"
	aria-labelledby="quick-add-title"
	tabindex="-1"
	onkeydown={handleKeydown}
>
	<div class="modal-card">
		<p class="eyebrow">Quick-Add to {language.name} Vocabulary</p>
		<h2 id="quick-add-title" dir="auto">{term || 'New entry'}</h2>

		{#if error}
			<div class="status-banner error" role="alert">{error}</div>
		{/if}

		<form class="form-stack" onsubmit={handleSubmit}>
			<div class="form-row-2">
				<label class="field">
					<span>Word or Expression</span>
					<input type="text" dir="auto" required bind:value={term} />
				</label>
				<label class="field">
					<span>Meaning / Translation</span>
					<input
						bind:this={meaningInput}
						type="text"
						dir="auto"
						required
						placeholder="milk / translation"
						bind:value={meaning}
					/>
				</label>
			</div>

			<div class="form-row-2">
				<label class="field">
					<span>Type</span>
					<select bind:value={itemType}>
						<option value="word">Word</option>
						<option value="idiom">Idiom / Expression</option>
					</select>
				</label>
				<label class="field">
					<span>Phonetic / Transliteration</span>
					<input type="text" placeholder="IPA / Pinyin / stress" bind:value={phonetic} />
				</label>
			</div>

			{#if classifications.length > 0}
				<label class="field">
					<span>Classification</span>
					<select bind:value={classificationId}>
						<option value="">Uncategorized</option>
						{#each classifications as cls}
							<option value={cls.id}>{cls.name}</option>
						{/each}
					</select>
				</label>
			{/if}

			{#if metadataFields.length > 0}
				<div class="form-row-2">
					{#each metadataFields as field}
						<label class="field">
							<span>{field.label}</span>
							<input
								type="text"
								dir="auto"
								placeholder={field.placeholder}
								value={metadata[field.key] ?? ''}
								oninput={(e) => (metadata = { ...metadata, [field.key]: e.currentTarget.value })}
							/>
						</label>
					{/each}
				</div>
			{/if}

			<label class="field">
				<span>Captured Context Sentence</span>
				<input type="text" dir="auto" bind:value={exampleSentence} />
			</label>

			<label class="checkbox-inline">
				<input type="checkbox" bind:checked={createFlashcard} />
				<span>Also add to FSRS Flashcards queue</span>
			</label>

			<div class="modal-actions">
				<span class="editor-hint" style="margin-right: auto;">Cmd/Ctrl+Enter to save · Esc to close</span>
				<button type="button" class="secondary-button" disabled={saving} onclick={onClose}>Cancel</button>
				<button type="submit" class="button" disabled={saving}>
					{saving ? 'Saving...' : 'Save to Vocabulary'}
				</button>
			</div>
		</form>
	</div>
</div>
