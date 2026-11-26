<script lang="ts">
	import { untrack } from 'svelte';
	import { createLanguage, deleteLanguage, updateLanguage } from '$lib/client/api/languages';
	import { LANGUAGE_COVER_PRESETS, type Language } from '$lib/shared/contracts';

	let {
		mode = 'create',
		initial = null,
		onSaved,
		onDeleted,
		onClose
	}: {
		mode?: 'create' | 'edit';
		initial?: Language | null;
		onSaved: (language: Language) => void;
		onDeleted?: (slug: string) => void;
		onClose: () => void;
	} = $props();

	function slugify(value: string): string {
		return value
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '');
	}

	const seed = untrack(() => ({ mode, initial }));
	let name = $state(seed.initial?.name ?? '');
	let slug = $state(seed.initial?.slug ?? '');
	let slugManuallyEdited = $state(seed.mode === 'edit');
	let nativeName = $state(seed.initial?.nativeName ?? '');
	let flagCode = $state(seed.initial?.flagCode ?? '');
	let cefrLevel = $state(seed.initial?.cefrLevel ?? 'A1');
	let speechLang = $state(seed.initial?.speechLang ?? 'en-US');
	let dictionaryUrl = $state(seed.initial?.dictionaryUrl ?? '');
	let coverImageUrl = $state(seed.initial?.coverImageUrl ?? LANGUAGE_COVER_PRESETS[0]?.id ?? 'preset:rose');
	let busy = $state(false);
	let confirmDelete = $state(false);
	let error = $state<string | null>(null);

	function handleNameInput(value: string): void {
		name = value;
		if (!slugManuallyEdited && mode === 'create') {
			slug = slugify(value);
		}
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			if (mode === 'create') {
				const created = await createLanguage({
					slug: slug.trim().toLowerCase(),
					name: name.trim(),
					nativeName: nativeName.trim(),
					flagCode: flagCode.trim().toUpperCase(),
					coverImageUrl: coverImageUrl || null,
					cefrLevel: cefrLevel.trim() || 'A1',
					dictionaryUrl: dictionaryUrl.trim() || null,
					speechLang: speechLang.trim() || 'en-US',
					vocabSchemaJson: '[]'
				});
				onSaved(created);
			} else if (initial) {
				const updated = await updateLanguage(initial.slug, {
					name: name.trim(),
					nativeName: nativeName.trim(),
					flagCode: flagCode.trim().toUpperCase(),
					coverImageUrl: coverImageUrl || null,
					cefrLevel: cefrLevel.trim() || 'A1',
					dictionaryUrl: dictionaryUrl.trim() || null,
					speechLang: speechLang.trim() || 'en-US'
				});
				onSaved(updated);
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to save language.';
		} finally {
			busy = false;
		}
	}

	async function handleArchiveToggle(): Promise<void> {
		if (!initial) return;
		busy = true;
		error = null;
		try {
			const updated = await updateLanguage(initial.slug, { isArchived: !initial.isArchived });
			onSaved(updated);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to archive language.';
		} finally {
			busy = false;
		}
	}

	async function handleDelete(): Promise<void> {
		if (!initial) return;
		busy = true;
		error = null;
		try {
			await deleteLanguage(initial.slug);
			onDeleted?.(initial.slug);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to delete language.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="language-form-title">
	<div class="modal-card">
		<p class="eyebrow">{mode === 'create' ? 'New Language Workspace' : 'Edit Language Workspace'}</p>
		<h2 id="language-form-title">{mode === 'create' ? 'Add a language' : initial?.name}</h2>

		{#if error}
			<div class="status-banner error" role="alert">{error}</div>
		{/if}

		<form class="form-stack" onsubmit={handleSubmit}>
			<div class="form-row-2">
				<label class="field">
					<span>Language Name</span>
					<input
						type="text"
						required
						placeholder="Russian"
						value={name}
						oninput={(e) => handleNameInput(e.currentTarget.value)}
					/>
				</label>
				<label class="field">
					<span>Native Name</span>
					<input type="text" dir="auto" placeholder="Русский" bind:value={nativeName} />
				</label>
			</div>

			<div class="form-row-2">
				<label class="field">
					<span>Workspace Slug</span>
					<input
						type="text"
						required
						disabled={mode === 'edit'}
						placeholder="russian"
						value={slug}
						oninput={(e) => {
							slugManuallyEdited = true;
							slug = e.currentTarget.value;
						}}
					/>
				</label>
				<label class="field">
					<span>CEFR Level</span>
					<input type="text" placeholder="A1" bind:value={cefrLevel} />
				</label>
			</div>

			<div class="form-row-2">
				<label class="field">
					<span>Speech Locale (BCP-47)</span>
					<input type="text" placeholder="ru-RU" bind:value={speechLang} />
				</label>
				<label class="field">
					<span>Short Code</span>
					<input type="text" maxlength="12" placeholder="RU" bind:value={flagCode} />
				</label>
			</div>

			<label class="field">
				<span>Dictionary URL (Optional)</span>
				<input type="url" placeholder="https://context.reverso.net/translation/" bind:value={dictionaryUrl} />
			</label>

			<fieldset class="field-group">
				<legend>Cover Accent Preset</legend>
				<div class="swatch-row">
					{#each LANGUAGE_COVER_PRESETS as preset}
						<button
							type="button"
							class="swatch-button"
							class:selected={coverImageUrl === preset.id}
							onclick={() => (coverImageUrl = preset.id)}
						>
							{preset.label}
						</button>
					{/each}
				</div>
			</fieldset>

			<div class="modal-actions">
				<button type="button" class="secondary-button" disabled={busy} onclick={onClose}>Cancel</button>
				{#if mode === 'edit' && initial}
					<button type="button" class="secondary-button" disabled={busy} onclick={handleArchiveToggle}>
						{initial.isArchived ? 'Restore' : 'Archive'}
					</button>
				{/if}
				<button type="submit" class="button" disabled={busy}>
					{busy ? 'Saving...' : mode === 'create' ? 'Create Language' : 'Save Changes'}
				</button>
			</div>
		</form>

		{#if mode === 'edit' && initial}
			<div class="danger-zone">
				{#if confirmDelete}
					<p>Delete "{initial.name}" from SQLite? Your Obsidian `.md` files on disk are never deleted.</p>
					<div class="modal-actions">
						<button type="button" class="secondary-button" disabled={busy} onclick={() => (confirmDelete = false)}>
							Keep Language
						</button>
						<button type="button" class="danger-button" disabled={busy} onclick={handleDelete}>
							Confirm Delete
						</button>
					</div>
				{:else}
					<button type="button" class="text-button" onclick={() => (confirmDelete = true)}>
						Delete this language workspace...
					</button>
				{/if}
			</div>
		{/if}
	</div>
</div>
