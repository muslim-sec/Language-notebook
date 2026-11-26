<script lang="ts">
	import { moveGrammarLesson } from '$lib/client/api/grammar';
	import type { GrammarKanbanBoardData, GrammarKanbanCard, KanbanStatus } from '$lib/shared/contracts';

	let {
		board,
		languageSlug,
		selectedDocId,
		isRemoteReadOnly = false,
		onSelect,
		onBoardChanged
	}: {
		board: GrammarKanbanBoardData;
		languageSlug: string;
		selectedDocId: string | null;
		isRemoteReadOnly?: boolean;
		onSelect: (docId: string) => void;
		onBoardChanged: () => void;
	} = $props();

	const columns: { id: KanbanStatus; label: string }[] = [
		{ id: 'not_started', label: 'Not started' },
		{ id: 'in_progress', label: 'In progress' },
		{ id: 'done', label: 'Done' },
		{ id: 'to_revise', label: 'To revise' },
		{ id: 'revised', label: 'Revised' }
	];

	let levelFilter = $state('');
	let tagFilter = $state('');
	let overdueOnly = $state(false);
	let draggedId = $state<string | null>(null);
	let dragOverCol = $state<KanbanStatus | null>(null);
	let busyId = $state<string | null>(null);
	let error = $state<string | null>(null);
	let completedPromptCard = $state<GrammarKanbanCard | null>(null);

	const filteredCards = $derived(
		board.cards.filter((card) => {
			if (levelFilter && card.level !== levelFilter) return false;
			if (tagFilter && !card.tags.includes(tagFilter)) return false;
			if (overdueOnly && !card.isOverdue) return false;
			return true;
		})
	);

	const selectedCard = $derived(filteredCards.find((card) => card.id === selectedDocId) ?? null);

	function formatDateInput(epochMs: number | null): string {
		if (!epochMs) return '';
		return new Date(epochMs).toISOString().slice(0, 10);
	}

	async function handleMove(
		card: GrammarKanbanCard,
		nextStatus: KanbanStatus,
		revisionDueAt?: number | null
	): Promise<void> {
		if (isRemoteReadOnly || busyId) return;
		busyId = card.id;
		error = null;
		try {
			const result = await moveGrammarLesson(card.id, {
				status: nextStatus,
				...(revisionDueAt !== undefined ? { revisionDueAt } : {})
			});
			if (result.promptPractice) {
				completedPromptCard = result.card;
			}
			onBoardChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to update grammar lesson status.';
		} finally {
			busyId = null;
		}
	}

	async function scheduleInDays(card: GrammarKanbanCard, days: number): Promise<void> {
		const targetMs = Date.now() + days * 86_400_000;
		await handleMove(card, 'to_revise', targetMs);
		completedPromptCard = null;
	}

	function handleDrop(targetCol: KanbanStatus): void {
		dragOverCol = null;
		if (!draggedId) return;
		const card = board.cards.find((item) => item.id === draggedId);
		draggedId = null;
		if (!card || card.kanbanStatus === targetCol) return;
		void handleMove(card, targetCol);
	}
</script>

<div class="kanban-controls">
	<div class="filter-bar">
		<select aria-label="Filter by CEFR level" bind:value={levelFilter}>
			<option value="">All levels</option>
			{#each board.availableLevels as level}
				<option value={level}>{level}</option>
			{/each}
		</select>

		<select aria-label="Filter by tag" bind:value={tagFilter}>
			<option value="">All tags</option>
			{#each board.availableTags as tag}
				<option value={tag}>#{tag}</option>
			{/each}
		</select>

		<button
			type="button"
			class="swatch-button"
			class:selected={overdueOnly}
			onclick={() => (overdueOnly = !overdueOnly)}
		>
			Overdue ({board.overdueCount})
		</button>
	</div>

	{#if selectedCard && !isRemoteReadOnly}
		<div class="selected-meta-bar">
			<label class="inline-field">
				<span>Stage</span>
				<select
					aria-label="Lesson Kanban stage"
					value={selectedCard.kanbanStatus}
					disabled={busyId === selectedCard.id || selectedCard.isLocked}
					onchange={(e) => handleMove(selectedCard, e.currentTarget.value as KanbanStatus)}
				>
					{#each columns as col}
						<option value={col.id}>{col.label}</option>
					{/each}
				</select>
			</label>

			<label class="inline-field">
				<span>Revision due</span>
				<input
					type="date"
					value={formatDateInput(selectedCard.revisionDueAt)}
					disabled={busyId === selectedCard.id || selectedCard.isLocked}
					onchange={(e) => {
						const val = e.currentTarget.value;
						const nextMs = val ? Date.parse(`${val}T09:00:00Z`) : null;
						void handleMove(selectedCard, selectedCard.kanbanStatus, nextMs);
					}}
				/>
			</label>
		</div>
	{/if}
</div>

{#if error}
	<div class="status-banner error" role="alert">{error}</div>
{/if}

{#if completedPromptCard}
	<div class="prompt-banner" role="status">
		<div>
			<strong dir="auto">Completed "{completedPromptCard.title}".</strong>
			<span>Keep it fresh in memory: schedule a spaced revision or review linked vocabulary.</span>
		</div>
		<div class="prompt-actions">
			<button type="button" class="secondary-button" onclick={() => completedPromptCard && scheduleInDays(completedPromptCard, 3)}>
				Revise in 3 days
			</button>
			<button type="button" class="secondary-button" onclick={() => completedPromptCard && scheduleInDays(completedPromptCard, 7)}>
				Revise in 7 days
			</button>
			<a class="button" href={`/languages/${languageSlug}/vocabulary`}>Review vocabulary</a>
			<button type="button" class="text-button" onclick={() => (completedPromptCard = null)}>Dismiss</button>
		</div>
	</div>
{/if}

<div class="kanban">
	{#each columns as col}
		{@const colCards = filteredCards.filter((card) => card.kanbanStatus === col.id)}
		<section
			class="kanban-column"
			class:drop-active={dragOverCol === col.id}
			aria-label={col.label}
			ondragover={(event) => {
				if (isRemoteReadOnly) return;
				event.preventDefault();
				dragOverCol = col.id;
			}}
			ondragleave={() => {
				if (dragOverCol === col.id) dragOverCol = null;
			}}
			ondrop={(event) => {
				event.preventDefault();
				handleDrop(col.id);
			}}
		>
			<h3>{col.label} <span>({colCards.length})</span></h3>
			<div class="column-stack">
				{#each colCards as lesson}
					<button
						type="button"
						class="lesson-card"
						class:chosen={selectedDocId === lesson.id}
						draggable={!isRemoteReadOnly && !lesson.isLocked}
						ondragstart={() => (draggedId = lesson.id)}
						ondragend={() => {
							draggedId = null;
							dragOverCol = null;
						}}
						onclick={() => onSelect(lesson.id)}
					>
						<span>
							{lesson.level ?? '—'}{#if lesson.isLocked} · Locked{/if}
						</span>
						<strong dir="auto">{lesson.title}</strong>
						{#if lesson.isOverdue}
							<small class="overdue-pill">{lesson.daysOverdue}d overdue</small>
						{:else if lesson.revisionDueAt}
							<small>Revise {formatDateInput(lesson.revisionDueAt)}</small>
						{/if}
						{#if lesson.tags.length > 0}
							<div class="card-tag-row">
								{#each lesson.tags.slice(0, 3) as tag}
									<span class="mini-tag">#{tag}</span>
								{/each}
							</div>
						{/if}
					</button>
				{:else}
					<p class="empty-column">Drop or add a lesson</p>
				{/each}
			</div>
		</section>
	{/each}
</div>
