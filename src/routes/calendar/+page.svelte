<script lang="ts">
	import { languages } from '$lib/client/demo-languages';
</script>

<main class="simple-page global-calendar">
	<a href="/">← Dashboard</a>
	<p class="eyebrow">Across all languages</p>
	<h1>Global calendar</h1>
	<p>One calm view of every study session, task, and planned review.</p>
	<section class="global-schedule">
		{#each languages as language, index}
			<a href={`/languages/${language.slug}/calendar`} class:rose={language.accent === 'rose'} class:sage={language.accent === 'sage'} class:cobalt={language.accent === 'cobalt'}>
				<span>{index === 0 ? 'Today · 18:00' : index === 1 ? 'Tomorrow · 19:00' : 'Saturday · 20:00'}</span>
				<div><strong>{language.name} study session</strong><small>{language.tasks[0]?.title ?? 'Study session'} · {language.tasks[0]?.minutes ?? 20} min</small></div>
				<em>Open language calendar →</em>
			</a>
		{/each}
	</section>
</main>
