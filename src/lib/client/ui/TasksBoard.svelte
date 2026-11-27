<script lang="ts">
	import { createStudyTask, deleteStudyTask, updateStudyTask } from '$lib/client/api/calendar';
	import type { StudyTask } from '$lib/shared/contracts';

	let {
		languageSlug = null,
		tasks,
		isRemoteReadOnly = false,
		onChanged
	}: {
		languageSlug?: string | null;
		tasks: StudyTask[];
		isRemoteReadOnly?: boolean;
		onChanged: () => void;
	} = $props();

	let title = $state('');
	let estimatedMinutes = $state('25');
	let dueDate = $state('');
	let remindTime = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	function formatEpoch(ms: number | null): string {
		if (!ms) return '';
		return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
	}

	async function handleAddTask(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!title.trim() || busy || isRemoteReadOnly) return;
		busy = true;
		error = null;
		try {
			const dueAt = dueDate ? Date.parse(`${dueDate}T${remindTime || '09:00'}:00`) : null;
			const remindAt = dueDate && remindTime ? dueAt : null;
			const mins = Number(estimatedMinutes);
			await createStudyTask({
				languageSlug,
				title: title.trim(),
				estimatedMinutes: Number.isFinite(mins) && mins > 0 ? Math.round(mins) : null,
				dueAt: dueAt && Number.isFinite(dueAt) ? dueAt : null,
				remindAt: remindAt && Number.isFinite(remindAt) ? remindAt : null
			});
			title = '';
			dueDate = '';
			remindTime = '';
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to add study task.';
		} finally {
			busy = false;
		}
	}

	async function toggleTask(task: StudyTask): Promise<void> {
		if (isRemoteReadOnly || busy) return;
		busy = true;
		try {
			await updateStudyTask(task.id, { isCompleted: !task.isCompleted });
			onChanged();
		} finally {
			busy = false;
		}
	}

	async function snoozeTask(task: StudyTask, minutes: number): Promise<void> {
		if (isRemoteReadOnly || busy) return;
		busy = true;
		try {
			await updateStudyTask(task.id, { snoozeMinutes: minutes });
			onChanged();
		} finally {
			busy = false;
		}
	}

	async function removeTask(id: string): Promise<void> {
		if (isRemoteReadOnly || busy) return;
		busy = true;
		try {
			await deleteStudyTask(id);
			onChanged();
		} finally {
			busy = false;
		}
	}
</script>

{#if error}
	<div class="status-banner error" role="alert">{error}</div>
{/if}

{#if !isRemoteReadOnly}
	<form class="panel form-stack" style="margin-bottom: 18px;" onsubmit={handleAddTask}>
		<div class="form-row-3">
			<label class="field">
				<span>Task</span>
				<input type="text" dir="auto" required placeholder="Review 20 Russian flashcards" bind:value={title} />
			</label>
			<label class="field">
				<span>Due Date</span>
				<input type="date" bind:value={dueDate} />
			</label>
			<label class="field">
				<span>Reminder Time (optional)</span>
				<input type="time" bind:value={remindTime} />
			</label>
		</div>
		<div class="modal-actions" style="justify-content: space-between;">
			<label class="inline-field">
				<span>Est. min</span>
				<input type="number" min="5" max="300" style="width: 82px;" bind:value={estimatedMinutes} />
			</label>
			<button type="submit" class="button" disabled={busy}>{busy ? 'Adding...' : 'Add Task'}</button>
		</div>
	</form>
{/if}

{#if tasks.length === 0}
	<div class="empty-panel">
		<p>No study tasks scheduled yet. Add a quick daily study goal above.</p>
	</div>
{:else}
	<div class="task-board">
		{#each tasks as task}
			<article class:complete={task.isCompleted}>
				<button
					type="button"
					class="task-check-btn"
					aria-label={task.isCompleted ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
					disabled={isRemoteReadOnly || busy}
					onclick={() => void toggleTask(task)}
				>
					{task.isCompleted ? '✓' : ''}
				</button>
				<div>
					<h3 dir="auto">{task.title}</h3>
					<p>
						{#if task.languageSlug}{task.languageSlug} · {/if}
						{#if task.estimatedMinutes}{task.estimatedMinutes} min{/if}
						{#if task.dueAt} · Due {formatEpoch(task.dueAt)}{/if}
						{#if task.snoozedUntil} · Snoozed until {formatEpoch(task.snoozedUntil)}{/if}
					</p>
				</div>
				{#if !isRemoteReadOnly}
					<div class="row-actions">
						{#if !task.isCompleted}
							<button type="button" class="text-button" onclick={() => void snoozeTask(task, 60)}>Snooze 1h</button>
						{/if}
						<button type="button" class="text-button" onclick={() => void removeTask(task.id)}>Delete</button>
					</div>
				{/if}
			</article>
		{/each}
	</div>
{/if}
