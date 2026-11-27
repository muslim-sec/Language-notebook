<script lang="ts">
	import LanguageWorkspace from '$lib/client/ui/LanguageWorkspace.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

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
	section="overview"
/>
