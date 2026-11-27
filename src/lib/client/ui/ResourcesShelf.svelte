<script lang="ts">
	import { createLanguageResource, deleteLanguageResource } from '$lib/client/api/resources';
	import type { Language, LanguageResource, ResourceCategory } from '$lib/shared/contracts';

	let {
		language,
		resources,
		isRemoteReadOnly = false,
		onChanged
	}: {
		language: Language;
		resources: LanguageResource[];
		isRemoteReadOnly?: boolean;
		onChanged: () => void;
	} = $props();

	const columns: { id: ResourceCategory; label: string; subtitle: string }[] = [
		{ id: 'youtube', label: 'YouTube & Podcasts', subtitle: 'Channels, playlists, and listening immersion' },
		{ id: 'tools', label: 'Tools & Dictionaries', subtitle: 'Grammar references, conjugators, and lookup tools' },
		{ id: 'culture', label: 'Culture & Reading', subtitle: 'News, literature, films, and cultural guides' }
	];

	let title = $state('');
	let url = $state('');
	let category = $state<ResourceCategory>('youtube');
	let notes = $state('');
	let tagsText = $state('');
	let saving = $state(false);
	let error = $state<string | null>(null);

	async function handleAdd(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!title.trim() || !url.trim() || saving || isRemoteReadOnly) return;
		saving = true;
		error = null;
		try {
			const tags = tagsText
				.split(',')
				.map((t) => t.trim())
				.filter(Boolean);
			await createLanguageResource({
				languageSlug: language.slug,
				category,
				title: title.trim(),
				url: url.trim(),
				notes: notes.trim() || null,
				tags
			});
			title = '';
			url = '';
			notes = '';
			tagsText = '';
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to save resource.';
		} finally {
			saving = false;
		}
	}

	async function handleDelete(id: string): Promise<void> {
		if (isRemoteReadOnly) return;
		error = null;
		try {
			await deleteLanguageResource(id);
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to remove resource.';
		}
	}
</script>

{#if error}
	<div class="status-banner error" role="alert">{error}</div>
{/if}

{#if !isRemoteReadOnly}
	<form class="panel resource-form" onsubmit={handleAdd}>
		<div class="form-row-3">
			<label class="field">
				<span>Resource Title</span>
				<input type="text" dir="auto" required placeholder="Russian with Max" bind:value={title} />
			</label>
			<label class="field">
				<span>URL (http/https)</span>
				<input type="url" required placeholder="https://www.youtube.com/..." bind:value={url} />
			</label>
			<label class="field">
				<span>Shelf Column</span>
				<select bind:value={category}>
					<option value="youtube">YouTube & Podcasts</option>
					<option value="tools">Tools & Dictionaries</option>
					<option value="culture">Culture & Reading</option>
				</select>
			</label>
		</div>
		<div class="form-row-2" style="margin-top: 10px;">
			<label class="field">
				<span>Notes (optional)</span>
				<input type="text" dir="auto" placeholder="Great comprehensible input for A2 listening" bind:value={notes} />
			</label>
			<label class="field">
				<span>Tags (comma separated)</span>
				<input type="text" placeholder="listening, podcast, A2" bind:value={tagsText} />
			</label>
		</div>
		<div class="modal-actions" style="justify-content: flex-start; margin-top: 12px;">
			<button type="submit" class="button" disabled={saving}>
				{saving ? 'Adding...' : 'Add to Shelf'}
			</button>
		</div>
	</form>
{/if}

<div class="resource-grid" style="margin-top: 18px;">
	{#each columns as col}
		{@const colItems = resources.filter((item) => item.category === col.id)}
		<section class="panel resource-column" aria-label={col.label}>
			<p class="eyebrow">{col.label}</p>
			<p class="quiet-label" style="margin-bottom: 14px;">{col.subtitle}</p>
			{#if colItems.length === 0}
				<p class="empty-column">No links pinned yet.</p>
			{:else}
				<ul class="resource-list">
					{#each colItems as item}
						<li>
							<div class="resource-item-head">
								<a href={item.url} target="_blank" rel="noopener noreferrer" dir="auto">
									{item.title} ↗
								</a>
								{#if !isRemoteReadOnly}
									<button type="button" class="text-button" onclick={() => void handleDelete(item.id)}>
										Remove
									</button>
								{/if}
							</div>
							{#if item.notes}
								<p dir="auto">{item.notes}</p>
							{/if}
							{#if item.tags.length > 0}
								<div class="card-tag-row">
									{#each item.tags as tag}
										<span class="mini-tag">#{tag}</span>
									{/each}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
</div>
