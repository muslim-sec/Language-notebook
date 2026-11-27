<script lang="ts">
	import { untrack } from 'svelte';
	import { fetchFlashcardDeck, setFlashcardSuspended, submitFlashcardReview } from '$lib/client/api/flashcards';
	import type {
		FlashcardDeckResponse,
		FlashcardRating,
		Language,
		VocabularyItemType
	} from '$lib/shared/contracts';
	import AudioPlayButton from './AudioPlayButton.svelte';

	let {
		language,
		initialDeck,
		isRemoteReadOnly = false,
		onReviewed
	}: {
		language: Language;
		initialDeck: FlashcardDeckResponse;
		isRemoteReadOnly?: boolean;
		onReviewed?: () => void;
	} = $props();

	const seeded = untrack(() => initialDeck);
	let deck = $state<FlashcardDeckResponse>(seeded);
	let levelFilter = $state('');
	let tagFilter = $state('');
	let typeFilter = $state<'' | VocabularyItemType>('');
	let dueOnly = $state(true);
	let revealed = $state(false);
	let busy = $state(false);
	let loading = $state(false);
	let sessionReviewed = $state(0);
	let error = $state<string | null>(null);
	let lastNotice = $state<string | null>(null);

	const activeCard = $derived(deck.cards[0] ?? null);

	const ratingButtons: { id: FlashcardRating; key: string; label: string }[] = [
		{ id: 'again', key: '1', label: 'Again' },
		{ id: 'hard', key: '2', label: 'Hard' },
		{ id: 'good', key: '3', label: 'Good' },
		{ id: 'easy', key: '4', label: 'Easy' }
	];

	function stateLabel(code: number): string {
		if (code === 0) return 'New';
		if (code === 1) return 'Learning';
		if (code === 2) return 'Review';
		return 'Relearning';
	}

	async function reloadDeck(): Promise<void> {
		loading = true;
		error = null;
		try {
			deck = await fetchFlashcardDeck({
				languageSlug: language.slug,
				level: levelFilter || undefined,
				tag: tagFilter || undefined,
				itemType: typeFilter || undefined,
				dueOnly
			});
			revealed = false;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to refresh flashcards.';
		} finally {
			loading = false;
		}
	}

	async function handleRate(rating: FlashcardRating): Promise<void> {
		if (!activeCard || busy || isRemoteReadOnly) return;
		busy = true;
		error = null;
		try {
			const res = await submitFlashcardReview(activeCard.id, rating);
			sessionReviewed += 1;
			const nextDate = new Date(res.nextDueAt).toLocaleDateString();
			lastNotice = `Rated "${activeCard.term}" as ${rating}. Next review: ${nextDate}.`;
			await reloadDeck();
			onReviewed?.();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to record flashcard review.';
		} finally {
			busy = false;
		}
	}

	async function handleSuspend(): Promise<void> {
		if (!activeCard || busy || isRemoteReadOnly) return;
		busy = true;
		error = null;
		try {
			await setFlashcardSuspended(activeCard.id, true);
			lastNotice = `Suspended "${activeCard.term}".`;
			await reloadDeck();
			onReviewed?.();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to suspend flashcard.';
		} finally {
			busy = false;
		}
	}

	function handleWindowKeydown(event: KeyboardEvent): void {
		const target = event.target as HTMLElement | null;
		if (
			target &&
			(target.tagName === 'INPUT' ||
				target.tagName === 'TEXTAREA' ||
				target.tagName === 'SELECT' ||
				target.isContentEditable)
		) {
			return;
		}
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		if (!activeCard || busy) return;

		if (event.code === 'Space') {
			event.preventDefault();
			revealed = !revealed;
			return;
		}

		if (revealed && !isRemoteReadOnly) {
			if (event.key === '1') {
				event.preventDefault();
				void handleRate('again');
			} else if (event.key === '2') {
				event.preventDefault();
				void handleRate('hard');
			} else if (event.key === '3') {
				event.preventDefault();
				void handleRate('good');
			} else if (event.key === '4') {
				event.preventDefault();
				void handleRate('easy');
			}
		}
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div class="fsrs-summary-strip">
	<div class="fsrs-stat"><strong>{deck.summary.dueCount}</strong><span>Due now</span></div>
	<div class="fsrs-stat"><strong>{deck.summary.newCount}</strong><span>New</span></div>
	<div class="fsrs-stat"><strong>{deck.summary.learningCount}</strong><span>Learning</span></div>
	<div class="fsrs-stat"><strong>{deck.summary.reviewedTodayCount}</strong><span>Reviewed today</span></div>
	<div class="fsrs-stat"><strong>{deck.summary.totalCount}</strong><span>Total cards</span></div>
</div>

<div class="kanban-controls">
	<div class="filter-bar">
		<select aria-label="Filter flashcards by CEFR level" bind:value={levelFilter} onchange={() => void reloadDeck()}>
			<option value="">All levels</option>
			{#each deck.summary.availableLevels as lvl}
				<option value={lvl}>{lvl}</option>
			{/each}
		</select>

		<select aria-label="Filter flashcards by tag" bind:value={tagFilter} onchange={() => void reloadDeck()}>
			<option value="">All tags</option>
			{#each deck.summary.availableTags as tag}
				<option value={tag}>#{tag}</option>
			{/each}
		</select>

		<select aria-label="Filter flashcards by type" bind:value={typeFilter} onchange={() => void reloadDeck()}>
			<option value="">Words & idioms</option>
			<option value="word">Words only</option>
			<option value="idiom">Idioms only</option>
		</select>

		<button
			type="button"
			class="swatch-button"
			class:selected={dueOnly}
			onclick={() => {
				dueOnly = !dueOnly;
				void reloadDeck();
			}}
		>
			{dueOnly ? 'Due queue only' : 'Practice all cards'}
		</button>
	</div>
</div>

{#if error}
	<div class="status-banner error" role="alert">{error}</div>
{:else if lastNotice}
	<div class="status-banner" role="status">{lastNotice}</div>
{/if}

{#if loading}
	<div class="empty-panel"><p>Loading FSRS deck...</p></div>
{:else if !activeCard}
	<div class="empty-panel">
		{#if deck.summary.totalCount === 0}
			<p>
				No flashcards for {language.name} yet. Add words in Vocabulary or Quick-Add from Markdown reading previews to
				populate your spaced-repetition queue.
			</p>
			<a class="button" href={`/languages/${language.slug}/vocabulary`}>Go to Vocabulary</a>
		{:else if dueOnly}
			<p>
				All caught up for now{#if sessionReviewed > 0} ({sessionReviewed} reviewed this session){/if}. No cards match
				the current due filter.
			</p>
			<button
				type="button"
				class="secondary-button"
				onclick={() => {
					dueOnly = false;
					void reloadDeck();
				}}
			>
				Browse all {deck.summary.totalCount} cards
			</button>
		{:else}
			<p>No flashcards match your current level/tag filter.</p>
			<button
				type="button"
				class="secondary-button"
				onclick={() => {
					levelFilter = '';
					tagFilter = '';
					typeFilter = '';
					void reloadDeck();
				}}
			>
				Reset filters
			</button>
		{/if}
	</div>
{:else}
	<article class="flashcard ruled-surface" aria-live="polite">
		<div class="flashcard-meta-row">
			<span class="mode-pill">
				{stateLabel(activeCard.state)} · {activeCard.cefrLevel ?? language.cefrLevel} · {activeCard.itemType}
			</span>
			<span class="quiet-label">{deck.cards.length} remaining in queue</span>
			{#if !isRemoteReadOnly}
				<button type="button" class="text-button" disabled={busy} onclick={handleSuspend}>Suspend</button>
			{/if}
		</div>

		<h3 dir="auto" class="lang-content">{activeCard.term}</h3>

		{#if activeCard.phonetic}
			<p class="phonetic">{activeCard.phonetic}</p>
		{/if}

		<div class="flashcard-audio">
			<AudioPlayButton text={activeCard.term} speechLang={activeCard.speechLang} audioPath={activeCard.audioPath} />
		</div>

		{#if !revealed}
			<div class="flashcard-reveal-box">
				<button type="button" class="button" onclick={() => (revealed = true)}>Show Answer (Space)</button>
				<p class="flashcard-hint">Press Space to flip · Keys 1–4 to rate</p>
			</div>
		{:else}
			<div class="flashcard-answer">
				<p class="answer-meaning" dir="auto">{activeCard.meaning}</p>

				{#if Object.keys(activeCard.metadata).length > 0}
					<div class="card-tag-row" style="justify-content: center; margin-bottom: 12px;">
						{#each Object.entries(activeCard.metadata) as [key, value]}
							<span class="mini-tag">{key}: {value}</span>
						{/each}
					</div>
				{/if}

				{#if activeCard.exampleSentence}
					<blockquote class="answer-example" dir="auto">
						<p>{activeCard.exampleSentence}</p>
						{#if activeCard.exampleTranslation}
							<small>{activeCard.exampleTranslation}</small>
						{/if}
					</blockquote>
				{/if}

				{#if isRemoteReadOnly}
					<p class="flashcard-hint">Read-only remote mode: review ratings are disabled outside localhost.</p>
				{:else}
					<div class="ratings" role="group" aria-label="FSRS recall rating">
						{#each ratingButtons as btn}
							<button
								type="button"
								class={`rating-btn rating-${btn.id}`}
								disabled={busy}
								onclick={() => void handleRate(btn.id)}
							>
								<kbd>{btn.key}</kbd>
								<strong>{btn.label}</strong>
								<span>{activeCard.intervalPreviews[btn.id]}</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</article>
{/if}
