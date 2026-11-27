<script lang="ts">
	import { createStickyNote, deleteStickyNote, updateStickyNote } from '$lib/client/api/resources';
	import type { AccentColor, StickyNote } from '$lib/shared/contracts';

	let {
		languageSlug = null,
		notes,
		isRemoteReadOnly = false,
		onChanged
	}: {
		languageSlug?: string | null;
		notes: StickyNote[];
		isRemoteReadOnly?: boolean;
		onChanged: () => void;
	} = $props();

	let showAdd = $state(false);
	let title = $state('');
	let body = $state('');
	let colorToken = $state<AccentColor>('peach');
	let busy = $state(false);
	let error = $state<string | null>(null);

	const colors: AccentColor[] = ['peach', 'sage', 'rose', 'lavender', 'cobalt'];

	async function handleCreate(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!title.trim() || busy || isRemoteReadOnly) return;
		busy = true;
		error = null;
		try {
			await createStickyNote({
				languageSlug,
				title: title.trim(),
				body: body.trim(),
				colorToken,
				isPinned: false
			});
			title = '';
			body = '';
			showAdd = false;
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to add sticky note.';
		} finally {
			busy = false;
		}
	}

	async function togglePin(note: StickyNote): Promise<void> {
		if (isRemoteReadOnly || busy) return;
		busy = true;
		try {
			await updateStickyNote(note.id, { isPinned: !note.isPinned });
			onChanged();
		} finally {
			busy = false;
		}
	}

	async function removeNote(id: string): Promise<void> {
		if (isRemoteReadOnly || busy) return;
		busy = true;
		try {
			await deleteStickyNote(id);
			onChanged();
		} finally {
			busy = false;
		}
	}
</script>

<section class="sticky-section" aria-label="Pinned sticky notes">
	<div class="sticky-header">
		<div>
			<p class="eyebrow">Desk Reminders & Quick Formulas</p>
			<h3 class="handwriting-accent">Sticky notes</h3>
		</div>
		{#if !isRemoteReadOnly}
			<button type="button" class="secondary-button" onclick={() => (showAdd = !showAdd)}>
				{showAdd ? 'Close' : '+ Sticky Note'}
			</button>
		{/if}
	</div>

	{#if error}
		<div class="status-banner error" role="alert">{error}</div>
	{/if}

	{#if showAdd && !isRemoteReadOnly}
		<form class="panel form-stack" style="margin-bottom: 14px;" onsubmit={handleCreate}>
			<div class="form-row-2">
				<label class="field">
					<span>Heading</span>
					<input type="text" dir="auto" required placeholder="Accusative endings tip" bind:value={title} />
				</label>
				<label class="field">
					<span>Paper Tint</span>
					<select bind:value={colorToken}>
						{#each colors as color}
							<option value={color}>{color}</option>
						{/each}
					</select>
				</label>
			</div>
			<label class="field">
				<span>Note</span>
				<textarea class="import-textarea" rows="3" dir="auto" placeholder="Short rule, phrase, or goal..." bind:value={body}></textarea>
			</label>
			<div class="modal-actions">
				<button type="submit" class="button" disabled={busy}>{busy ? 'Saving...' : 'Pin Note'}</button>
			</div>
		</form>
	{/if}

	{#if notes.length === 0}
		<p class="quiet-label">No sticky notes pinned to this desk yet.</p>
	{:else}
		<div class="sticky-grid">
			{#each notes as note}
				<article class={`sticky-card tint-${note.colorToken}`}>
					<header>
						<strong class="handwriting-accent" dir="auto">{note.title}</strong>
						{#if !isRemoteReadOnly}
							<div class="row-actions">
								<button type="button" class="text-button" onclick={() => void togglePin(note)}>
									{note.isPinned ? 'Unpin' : 'Pin'}
								</button>
								<button type="button" class="text-button" onclick={() => void removeNote(note.id)}>
									Delete
								</button>
							</div>
						{/if}
					</header>
					{#if note.body}
						<p dir="auto">{note.body}</p>
					{/if}
				</article>
			{/each}
		</div>
	{/if}
</section>
