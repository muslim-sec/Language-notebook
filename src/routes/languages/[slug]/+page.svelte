<script lang="ts">
	import { page } from '$app/state';
	import LanguageWorkspace from '$lib/client/ui/LanguageWorkspace.svelte';
	import { findLanguage } from '$lib/client/demo-languages';
	const language = $derived(findLanguage(page.params.slug ?? ''));
</script>

{#if language}
	<LanguageWorkspace {language} />
{:else}
	<main class="simple-page"><a href="/">← All languages</a><p class="eyebrow">Not found</p><h1>Language not found</h1></main>
{/if}
