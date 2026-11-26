<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import LanguageFormModal from '$lib/client/ui/LanguageFormModal.svelte';
	import type { Language } from '$lib/shared/contracts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let showCreateModal = $state(false);
	let editingLanguage = $state<Language | null>(null);

	function coverAccent(coverImageUrl: string | null): string {
		if (!coverImageUrl) return 'lavender';
		if (coverImageUrl.startsWith('preset:')) return coverImageUrl.slice(7);
		return 'lavender';
	}

	const totalDue = $derived(data.languages.reduce((sum, lang) => sum + lang.dueCount, 0));
	const totalDocs = $derived(data.languages.reduce((sum, lang) => sum + lang.grammarCount + lang.noteCount, 0));

	async function handleLanguageChanged(): Promise<void> {
		showCreateModal = false;
		editingLanguage = null;
		await invalidateAll();
	}
</script>

<main class="shell">
	<aside class="sidebar" aria-label="Primary navigation">
		<a class="brand" href="/">Language<br />Notebook</a>
		<nav>
			<a class="active" href="/">Dashboard</a>
			<a href="/calendar">Calendar</a>
			<a href="/settings">Settings</a>
		</nav>
		<p class="sidebar-note">
			Your notes stay yours.<br />
			{#if data.vaultStatus.isAccessible}
				Vault connected ({data.vaultStatus.documentCount} docs)
			{:else if data.vaultStatus.isConfigured}
				Vault path inaccessible
			{:else}
				Vault not connected yet
			{/if}
		</p>
	</aside>

	<section class="workspace">
		<header class="page-header">
			<div>
				<p class="eyebrow">Personal Language Workspace</p>
				<h1 class="handwriting-accent">Good afternoon.</h1>
				<p class="lede">A quiet, local-first desk for the languages you are building from your Obsidian vault.</p>
			</div>
			<div class="header-actions">
				{#if !data.isRemoteReadOnly}
					<button type="button" class="button" onclick={() => (showCreateModal = true)}>Add language</button>
				{/if}
				<a class="secondary-button" href="/settings">
					{data.vaultStatus.isAccessible ? 'Vault settings' : 'Connect vault'}
				</a>
			</div>
		</header>

		<section class="study-card" aria-labelledby="study-next-title">
			<div>
				<p class="eyebrow">Vault & Study Status</p>
				{#if !data.vaultStatus.isConfigured}
					<h2 id="study-next-title">Connect your Obsidian folder</h2>
					<p>Point Settings to your macOS Obsidian vault to read, index, and safely quick-edit your Markdown lessons.</p>
				{:else if !data.vaultStatus.isAccessible}
					<h2 id="study-next-title">Obsidian vault folder unavailable</h2>
					<p>{data.vaultStatus.error ?? 'Check your configured vault path in Settings.'}</p>
				{:else if data.languages.length === 0}
					<h2 id="study-next-title">Create your first language workspace</h2>
					<p>Adding a language creates its SQLite workspace and provisions Grammar, Reading, Writing, and Notes folders in your vault.</p>
				{:else}
					<h2 id="study-next-title">{data.languages.length} active {data.languages.length === 1 ? 'language' : 'languages'} indexed</h2>
					<p>Vault root: <code>{data.vaultStatus.vaultRootPath}</code> · {totalDocs} Markdown files linked.</p>
				{/if}
			</div>
			<span class="count">{totalDue} due</span>
		</section>

		<section aria-labelledby="languages-title">
			<div class="section-heading">
				<div>
					<p class="eyebrow">Your collection</p>
					<h2 id="languages-title">Languages</h2>
				</div>
				<a class="quiet-label" href={data.includeArchived ? '/' : '/?archived=true'}>
					{data.includeArchived ? 'Hide archived' : 'Show archived'}
				</a>
			</div>

			{#if data.languages.length === 0}
				<div class="empty-panel">
					<p>No language workspaces yet. Create Russian, Turkish, Chinese, English, or any language you study.</p>
					{#if !data.isRemoteReadOnly}
						<button type="button" class="button" onclick={() => (showCreateModal = true)}>Add your first language</button>
					{/if}
				</div>
			{:else}
				<div class="language-grid">
					{#each data.languages as language}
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
									<button
										type="button"
										class="text-button"
										onclick={() => (editingLanguage = language)}
									>
										Edit
									</button>
								{/if}
							</div>
							<a class="card-link-body" href={`/languages/${language.slug}`}>
								<h3>{language.name}</h3>
								<p class="native" dir="auto">{language.nativeName || language.slug}</p>
								<div class="card-stats">
									<span>{language.grammarCount} grammar</span>
									<span>{language.noteCount} notes</span>
									<span>{language.vocabCount} words</span>
								</div>
								<span class="card-cta">Open workspace →</span>
							</a>
						</article>
					{/each}
				</div>
			{/if}
		</section>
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
