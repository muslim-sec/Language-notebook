<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import AppSidebar from '$lib/client/ui/AppSidebar.svelte';
	import LanguageFormModal from '$lib/client/ui/LanguageFormModal.svelte';
	import type { Language } from '$lib/shared/contracts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let filterMode = $state<'active' | 'archived' | 'all'>('active');
	let search = $state('');
	let showCreateModal = $state(false);
	let editingLanguage = $state<Language | null>(null);

	function coverAccent(coverImageUrl: string | null): string {
		if (!coverImageUrl) return 'lavender';
		return coverImageUrl.startsWith('preset:') ? coverImageUrl.slice(7) : 'lavender';
	}

	const activeCount = $derived(data.languages.filter((l) => !l.isArchived).length);
	const archivedCount = $derived(data.languages.filter((l) => l.isArchived).length);

	const filteredLanguages = $derived(
		data.languages.filter((lang) => {
			if (filterMode === 'active' && lang.isArchived) return false;
			if (filterMode === 'archived' && !lang.isArchived) return false;
			if (search.trim()) {
				const q = search.trim().toLowerCase();
				const hit =
					lang.name.toLowerCase().includes(q) ||
					lang.nativeName.toLowerCase().includes(q) ||
					lang.slug.toLowerCase().includes(q) ||
					lang.cefrLevel.toLowerCase().includes(q);
				if (!hit) return false;
			}
			return true;
		})
	);

	async function handleLanguageChanged(): Promise<void> {
		showCreateModal = false;
		editingLanguage = null;
		await invalidateAll();
	}
</script>

<main class="shell">
	<AppSidebar vaultStatus={data.vaultStatus} />

	<section class="workspace">
		<header class="page-header">
			<div>
				<p class="eyebrow">All Workspaces</p>
				<h1 class="handwriting-accent">Languages</h1>
				<p class="lede">
					Browse, filter, and manage every language notebook in your collection. Each language keeps its own Obsidian
					folders, grammar Kanban, vocabulary, idioms, flashcards, and resources.
				</p>
			</div>
			{#if !data.isRemoteReadOnly}
				<div class="header-actions">
					<button type="button" class="button" onclick={() => (showCreateModal = true)}>Add language</button>
				</div>
			{/if}
		</header>

		<div class="languages-toolbar">
			<div class="swatch-row">
				<button
					type="button"
					class="swatch-button"
					class:selected={filterMode === 'active'}
					onclick={() => (filterMode = 'active')}
				>
					Active ({activeCount})
				</button>
				<button
					type="button"
					class="swatch-button"
					class:selected={filterMode === 'archived'}
					onclick={() => (filterMode = 'archived')}
				>
					Archived ({archivedCount})
				</button>
				<button
					type="button"
					class="swatch-button"
					class:selected={filterMode === 'all'}
					onclick={() => (filterMode = 'all')}
				>
					All ({data.languages.length})
				</button>
			</div>
			<input
				type="search"
				class="languages-search"
				placeholder="Filter languages..."
				aria-label="Filter languages"
				bind:value={search}
			/>
		</div>

		{#if filteredLanguages.length === 0}
			<div class="empty-panel">
				<p>
					{#if search.trim()}
						No languages match "{search}".
					{:else if filterMode === 'archived'}
						No archived languages.
					{:else}
						No languages yet. Add your first language workspace to start organizing lessons and flashcards.
					{/if}
				</p>
				{#if !data.isRemoteReadOnly && !search.trim() && filterMode !== 'archived'}
					<button type="button" class="button" onclick={() => (showCreateModal = true)}>Add language</button>
				{/if}
			</div>
		{:else}
			<div class="language-grid">
				{#each filteredLanguages as language}
					{@const accent = coverAccent(language.coverImageUrl)}
					<article
						class="language-card"
						class:rose={accent === 'rose'}
						class:sage={accent === 'sage'}
						class:cobalt={accent === 'cobalt'}
						class:peach={accent === 'peach'}
						class:archived={language.isArchived}
					>
						<div class="card-top-row">
							<p class="card-level">
								{language.cefrLevel}{#if language.flagCode} · {language.flagCode}{/if}{#if language.isArchived} · Archived{/if}
							</p>
							{#if !data.isRemoteReadOnly}
								<button type="button" class="text-button" onclick={() => (editingLanguage = language)}>Edit</button>
							{/if}
						</div>

						<a class="card-link-body" href={`/languages/${language.slug}`}>
							<h3>{language.name}</h3>
							<p class="native" dir="auto">{language.nativeName || language.slug}</p>
							<div class="card-stats">
								<span>{language.grammarCount} grammar</span>
								<span>{language.noteCount} notes</span>
								<span>{language.vocabCount} words</span>
								<span>{language.dueCount} due</span>
							</div>
						</a>

						<div class="card-quick-nav">
							<a href={`/languages/${language.slug}/grammar`}>Grammar</a>
							<a href={`/languages/${language.slug}/vocabulary`}>Vocab</a>
							<a href={`/languages/${language.slug}/idioms`}>Idioms</a>
							<a href={`/languages/${language.slug}/flashcards`}>Flashcards</a>
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</section>
</main>

{#if showCreateModal}
	<LanguageFormModal mode="create" onSaved={handleLanguageChanged} onClose={() => (showCreateModal = false)} />
{/if}

{#if editingLanguage}
	<LanguageFormModal
		mode="edit"
		initial={editingLanguage}
		onSaved={handleLanguageChanged}
		onDeleted={handleLanguageChanged}
		onClose={() => (editingLanguage = null)}
	/>
{/if}
