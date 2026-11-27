<script lang="ts">
	import { page } from '$app/state';
	import LanguageWorkspace from '$lib/client/ui/LanguageWorkspace.svelte';
	import type { WorkspaceSection } from '$lib/shared/contracts';
	import type { PageData } from './$types';

	const VALID_SECTIONS = new Set<WorkspaceSection>([
		'grammar',
		'vocabulary',
		'idioms',
		'flashcards',
		'plan',
		'tasks',
		'calendar',
		'notes',
		'resources',
		'settings'
	]);

	let { data }: { data: PageData } = $props();
	const sectionParam = $derived(page.params.section ?? '');
	const section = $derived(
		VALID_SECTIONS.has(sectionParam as WorkspaceSection) ? (sectionParam as WorkspaceSection) : undefined
	);
</script>

{#if section}
	<LanguageWorkspace
		language={data.language}
		documents={data.documents}
		grammarBoard={data.grammarBoard}
		vocabularyItems={data.vocabularyItems}
		classifications={data.classifications}
		flashcardDeck={data.flashcardDeck}
		calendar={data.calendar}
		resources={data.resources}
		stickyNotes={data.stickyNotes}
		vaultStatus={data.vaultStatus}
		languageOverride={data.languageOverride}
		isRemoteReadOnly={data.isRemoteReadOnly}
		{section}
	/>
{:else}
	<main class="simple-page">
		<a href={`/languages/${data.language.slug}`}>← Back to {data.language.name}</a>
		<p class="eyebrow">Not found</p>
		<h1>Workspace section not found</h1>
	</main>
{/if}
