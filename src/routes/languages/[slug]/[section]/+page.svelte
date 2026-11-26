<script lang="ts">
	import { page } from '$app/state';
	import LanguageWorkspace from '$lib/client/ui/LanguageWorkspace.svelte';
	import { findLanguage, isWorkspaceSection } from '$lib/client/demo-languages';
	const language = $derived(findLanguage(page.params.slug ?? ''));
	const sectionParam = $derived(page.params.section ?? '');
	const section = $derived(isWorkspaceSection(sectionParam) ? sectionParam : undefined);
</script>

{#if language && section}
	<LanguageWorkspace {language} {section} />
{:else}
	<main class="simple-page"><a href="/">← All languages</a><p class="eyebrow">Not found</p><h1>Workspace section not found</h1></main>
{/if}
