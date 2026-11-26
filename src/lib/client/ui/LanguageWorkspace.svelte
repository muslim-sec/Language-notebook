<script lang="ts">
	import { getContext } from 'svelte';
	import type { DemoLanguage, WorkspaceSection } from '$lib/client/demo-languages';
	import { sections } from '$lib/client/demo-languages';
	import { SETTINGS_CONTEXT_KEY, type SettingsState } from '$lib/client/state/SettingsState.svelte';
	import { DEFAULT_GLOBAL_SETTINGS, resolveLanguageTypography } from '$lib/shared/typography';

	let { language, section = 'overview' }: { language: DemoLanguage; section?: WorkspaceSection | 'overview' } = $props();
	const settingsState = getContext<SettingsState | undefined>(SETTINGS_CONTEXT_KEY);
	const typography = $derived(resolveLanguageTypography(settingsState?.current ?? DEFAULT_GLOBAL_SETTINGS, language.slug));
	const statuses = ['Not started', 'In progress', 'Done', 'To revise', 'Revised'];
	let activeGrammar = $state<DemoLanguage['grammar'][number] | undefined>();
	$effect(() => {
		if (!activeGrammar || !language.grammar.includes(activeGrammar)) activeGrammar = language.grammar[0];
	});

	function sectionTitle(): string {
		return section === 'overview' ? 'Overview' : sections.find((item) => item.id === section)?.label ?? 'Workspace';
	}
</script>

<main
	class="language-workspace lang-content"
	data-script={typography.script}
	style={`--lang-font-family: ${typography.fontStack}; --lang-line-height: ${typography.lineHeight};`}
>
	<a class="back-link" href="/">← All languages</a>
	<header class="language-header" class:rose={language.accent === 'rose'} class:sage={language.accent === 'sage'} class:cobalt={language.accent === 'cobalt'}>
		<div>
			<p class="eyebrow">{language.level} workspace</p>
			<h1>{language.name}</h1>
			<p class="language-native" dir="auto">{language.nativeName} · {language.dictionary}</p>
		</div>
		<div class="language-stat"><strong>{language.vocabulary.length}</strong><span>words</span></div>
		<div class="language-stat"><strong>{language.grammar.length}</strong><span>lessons</span></div>
		<div class="language-stat"><strong>4</strong><span>due</span></div>
	</header>

	<nav class="workspace-nav" aria-label={`${language.name} workspace navigation`}>
		<a class:active={section === 'overview'} href={`/languages/${language.slug}`}>Overview</a>
		{#each sections as item}
			<a class:active={section === item.id} href={`/languages/${language.slug}/${item.id}`}>{item.label}</a>
		{/each}
	</nav>

	<section class="workspace-content">
		{#if section === 'overview'}
			<div class="content-title"><div><p class="eyebrow">Home</p><h2>Your {language.name} desk</h2></div><a class="button" href={`/languages/${language.slug}/flashcards`}>Start review</a></div>
			<div class="overview-grid">
				<article class="panel study-focus"><p class="eyebrow">Continue</p><h3>{language.grammar[0]?.title ?? 'Your first lesson'}</h3><p>Pick up your current grammar lesson, then add useful words to your review queue.</p><a href={`/languages/${language.slug}/grammar`}>Open grammar →</a></article>
				<article class="panel"><p class="eyebrow">This week</p><ul class="task-list">{#each language.tasks as task}<li class:done={task.done}><span></span><div><strong>{task.title}</strong><small>{task.date} · {task.minutes} min</small></div></li>{/each}</ul></article>
				<article class="panel"><p class="eyebrow">Quick links</p><div class="quick-links"><a href={`/languages/${language.slug}/vocabulary`}>Vocabulary <span>{language.vocabulary.length} items</span></a><a href={`/languages/${language.slug}/exercises`}>Exercises <span>3 ready</span></a><a href={`/languages/${language.slug}/calendar`}>Language calendar <span>This week</span></a></div></article>
			</div>
		{:else if section === 'grammar'}
			<div class="content-title"><div><p class="eyebrow">Five-stage lesson board</p><h2>Grammar notebook</h2></div><button class="button" type="button">New lesson</button></div>
			<div class="kanban">
				{#each statuses as status}
					<section class="kanban-column"><h3>{status}</h3><div class="column-stack">{#each language.grammar.filter((lesson) => lesson.status === status) as lesson}<button class:chosen={activeGrammar?.title === lesson.title} onclick={() => activeGrammar = lesson} type="button" class="lesson-card"><span>{lesson.level}</span><strong dir="auto">{lesson.title}</strong>{#if lesson.due}<small>Review {lesson.due}</small>{/if}</button>{:else}<p class="empty-column">No lessons here</p>{/each}</div></section>
				{/each}
			</div>
			{#if activeGrammar}<article class="lesson-preview"><p class="eyebrow">Lesson preview · {activeGrammar.level}</p><h3 dir="auto">{activeGrammar.title}</h3><p>Read-only lesson content will appear here once your Obsidian vault is connected. This browse view previews the final workspace structure and navigation.</p><div class="lesson-actions"><button type="button">Read lesson</button><button type="button">Add vocabulary</button></div></article>{/if}
		{:else if section === 'exercises'}
			<div class="content-title"><div><p class="eyebrow">Practice studio</p><h2>Exercises</h2></div><span class="quiet-label">Frontend preview</span></div>
			<div class="exercise-grid"><article class="panel exercise-card"><p class="eyebrow">Warm-up · 5 min</p><h3>Choose the right form</h3><p>Practice the grammar topic you studied most recently.</p><button type="button">Start exercise</button></article><article class="panel exercise-card"><p class="eyebrow">Vocabulary · 8 min</p><h3>Match word and meaning</h3><p>Use the saved vocabulary from this language.</p><button type="button">Start exercise</button></article><article class="panel exercise-card"><p class="eyebrow">Writing · 10 min</p><h3>Build a sentence</h3><p>Turn notes into short, guided output.</p><button type="button">Start exercise</button></article></div>
		{:else if section === 'vocabulary' || section === 'idioms'}
			<div class="content-title"><div><p class="eyebrow">{section === 'vocabulary' ? 'Words' : 'Expressions'}</p><h2>{section === 'vocabulary' ? 'Vocabulary' : 'Idioms'}</h2></div><button class="button" type="button">Add {section === 'vocabulary' ? 'word' : 'idiom'}</button></div>
			<div class="table-panel"><table><thead><tr>{#if section === 'vocabulary'}<th>Word</th><th>Meaning</th><th>Sound</th><th>Classification</th>{:else}<th>Expression</th><th>Meaning</th><th>Review</th>{/if}</tr></thead><tbody>{#if section === 'vocabulary'}{#each language.vocabulary as item}<tr><td dir="auto"><strong>{item.term}</strong></td><td>{item.meaning}</td><td><span class="phonetic">{item.phonetic}</span></td><td><span class="tag">{item.category}</span></td></tr>{/each}{:else}{#each language.idioms as item}<tr><td dir="auto"><strong>{item.term}</strong></td><td>{item.meaning}</td><td><button class="text-button" type="button">Review</button></td></tr>{/each}{/if}</tbody></table></div>
		{:else if section === 'flashcards'}
			<div class="content-title"><div><p class="eyebrow">Active recall</p><h2>Flashcards</h2></div><span class="count">4 due today</span></div>
			<article class="flashcard"><p class="eyebrow">{language.name} · New card</p><h3 dir="auto">{language.vocabulary[0]?.term ?? 'Ready to study'}</h3><p class="flashcard-hint">Press Space to reveal the meaning</p><div class="ratings"><button type="button">1<br /><span>Again</span></button><button type="button">2<br /><span>Hard</span></button><button type="button">3<br /><span>Good</span></button><button type="button">4<br /><span>Easy</span></button></div></article>
		{:else if section === 'planner'}
			<div class="content-title"><div><p class="eyebrow">Study path</p><h2>Planning</h2></div><button class="button" type="button">Plan session</button></div>
			<div class="timeline"><article><span>Today</span><div><h3>Grammar + flashcards</h3><p>25 min grammar review, then 10 minutes of active recall.</p></div></article><article><span>Fri</span><div><h3>Reading session</h3><p>Read one short text and save three useful expressions.</p></div></article><article><span>Sun</span><div><h3>Weekly reflection</h3><p>Move completed lessons to revision and plan the next week.</p></div></article></div>
		{:else if section === 'tasks'}
			<div class="content-title"><div><p class="eyebrow">Small, clear actions</p><h2>Tasks</h2></div><button class="button" type="button">New task</button></div>
			<div class="task-board">{#each language.tasks as task}<article class:complete={task.done}><span class="task-check">{task.done ? '✓' : ''}</span><div><h3>{task.title}</h3><p>{task.date} · estimated {task.minutes} minutes</p></div><button class="text-button" type="button">Open</button></article>{/each}</div>
		{:else if section === 'calendar'}
			<div class="content-title"><div><p class="eyebrow">{language.name} only</p><h2>Language calendar</h2></div><a class="quiet-label" href="/calendar">Open global calendar →</a></div>
			<div class="calendar-grid"><div class="calendar-week">Mon</div><div class="calendar-week">Tue</div><div class="calendar-week">Wed</div><div class="calendar-week">Thu</div><div class="calendar-week">Fri</div><div class="calendar-week">Sat</div><div class="calendar-week">Sun</div>{#each Array(21) as _, index}<div class="calendar-day"><span>{index + 1}</span>{#if index === 3}<em>{language.name} study<br />18:00</em>{/if}{#if index === 10}<em>Review cards<br />20:00</em>{/if}</div>{/each}</div>
		{:else if section === 'notes'}
			<div class="content-title"><div><p class="eyebrow">Your vault, your words</p><h2>Notes & Writing</h2></div><button class="button" type="button">New note</button></div>
			<div class="note-grid"><article class="panel"><p class="eyebrow">Reading</p><h3>Beginner dialogue notes</h3><p>Useful phrases captured from a short conversation.</p><a href={`/languages/${language.slug}/vocabulary`}>View linked words →</a></article><article class="panel"><p class="eyebrow">Essays</p><h3>My week</h3><p>A short writing draft ready to revisit.</p><a href={`/languages/${language.slug}/exercises`}>Practice writing →</a></article><article class="panel"><p class="eyebrow">Thoughts</p><h3>Small language wins</h3><p>A lightweight place for observations and questions.</p><a href={`/languages/${language.slug}/planner`}>Plan next step →</a></article></div>
		{:else if section === 'resources'}
			<div class="content-title"><div><p class="eyebrow">Curated shelf</p><h2>Resources</h2></div><button class="button" type="button">Add resource</button></div>
			<div class="resource-grid"><article class="panel"><p class="eyebrow">YouTube</p><h3>Beginner lessons</h3><p>One focused channel or playlist for structured input.</p></article><article class="panel"><p class="eyebrow">Tools</p><h3>{language.dictionary}</h3><p>Dictionary, conjugation tool, and pronunciation references.</p></article><article class="panel"><p class="eyebrow">Culture</p><h3>Stories & listening</h3><p>Links that make the language feel lived-in.</p></article></div>
		{/if}
	</section>
</main>
