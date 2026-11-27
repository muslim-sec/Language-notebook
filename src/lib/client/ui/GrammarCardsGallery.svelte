<script lang="ts">
	import type { GrammarKanbanBoardData, GrammarKanbanCard, KanbanStatus } from '$lib/shared/contracts';

	let {
		board,
		languageSlug,
		selectedDocId,
		isRemoteReadOnly = false,
		onSelect,
		onNewLesson
	}: {
		board: GrammarKanbanBoardData;
		languageSlug: string;
		selectedDocId: string | null;
		isRemoteReadOnly?: boolean;
		onSelect: (docId: string) => void;
		onNewLesson: () => void;
	} = $props();

	let search = $state('');
	let levelFilter = $state('');
	let stageFilter = $state<'' | KanbanStatus>('');

	const stageLabels: Record<KanbanStatus, string> = {
		not_started: 'Not started',
		in_progress: 'In progress',
		done: 'Done',
		to_revise: 'To revise',
		revised: 'Revised'
	};

	const filteredCards = $derived<GrammarKanbanCard[]>(
		board.cards.filter((card) => {
			if (levelFilter && card.level !== levelFilter) return false;
			if (stageFilter && card.kanbanStatus !== stageFilter) return false;
			if (search.trim()) {
				const q = search.trim().toLowerCase();
				const hit =
					card.title.toLowerCase().includes(q) ||
					card.tags.some((t) => t.toLowerCase().includes(q)) ||
					(card.level?.toLowerCase().includes(q) ?? false);
				if (!hit) return false;
			}
			return true;
		})
	);
</script>

<div class="kanban-controls">
	<div class="filter-bar">
		<input
			type="search"
			dir="auto"
			placeholder="Search grammar lessons..."
			aria-label="Search grammar lessons"
			bind:value={search}
		/>

		<select aria-label="Filter grammar cards by CEFR level" bind:value={levelFilter}>
			<option value="">All levels</option>
			{#each board.availableLevels as level}
				<option value={level}>{level}</option>
			{/each}
		</select>

		<select aria-label="Filter grammar cards by stage" bind:value={stageFilter}>
			<option value="">All stages</option>
			<option value="not_started">Not started</option>
			<option value="in_progress">In progress</option>
			<option value="done">Done</option>
			<option value="to_revise">To revise</option>
			<option value="revised">Revised</option>
		</select>
	</div>

	<a class="quiet-label" href={`/languages/${languageSlug}/plan`}>Track stages in Plan →</a>
</div>

<div class="grammar-gallery-grid" role="region" aria-label="Grammar lessons gallery">
	{#each filteredCards as lesson}
		<button
			type="button"
			class="grammar-card"
			class:chosen={selectedDocId === lesson.id}
			onclick={() => onSelect(lesson.id)}
		>
			<div class="grammar-card-cover ruled-surface">
				<span class="grammar-card-level">
					{lesson.level ?? 'A1'}{#if lesson.isLocked} · Locked{/if}
				</span>
				{#if lesson.isOverdue}
					<span class="overdue-pill">{lesson.daysOverdue}d overdue</span>
				{:else}
					<span class={`stage-pill stage-${lesson.kanbanStatus}`}>{stageLabels[lesson.kanbanStatus]}</span>
				{/if}
			</div>

			<div class="grammar-card-body">
				<strong dir="auto">{lesson.title}</strong>
				{#if lesson.tags.length > 0}
					<div class="card-tag-row">
						{#each lesson.tags.slice(0, 3) as tag}
							<span class="mini-tag">#{tag}</span>
						{/each}
					</div>
				{/if}
				<small>{lesson.relativePath}</small>
			</div>
		</button>
	{/each}

	{#if !isRemoteReadOnly}
		<button type="button" class="grammar-card grammar-card-new" onclick={onNewLesson}>
			<span>+ New lesson</span>
			<small>Creates a Markdown file in Obsidian</small>
		</button>
	{/if}
</div>
