<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<main class="simple-page global-calendar">
	<a href="/">← Dashboard</a>
	<p class="eyebrow">Across all languages</p>
	<h1 class="handwriting-accent">Global calendar</h1>
	<p>Scheduled study sessions, reminders, and recurring routines across your active language workspaces arrive in Milestone 5.</p>
	{#if data.languages.length === 0}
		<div class="empty-panel">
			<p>No active languages yet. Add a language from the Dashboard to start planning sessions.</p>
			<a class="button" href="/">Go to Dashboard</a>
		</div>
	{:else}
		<section class="global-schedule">
			{#each data.languages as language}
				<a href={`/languages/${language.slug}/calendar`}>
					<span>{language.cefrLevel}</span>
					<div>
						<strong>{language.name}</strong>
						<small>{language.grammarCount} grammar lessons · {language.vocabCount} words · {language.dueCount} due</small>
					</div>
					<em>Open workspace →</em>
				</a>
			{/each}
		</section>
	{/if}
</main>
