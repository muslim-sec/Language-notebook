<script lang="ts">
	import {
		createStudyEvent,
		createStudySchedule,
		deleteStudyEvent,
		deleteStudySchedule,
		updateStudyTask
	} from '$lib/client/api/calendar';
	import type { CalendarOverviewData, LanguageWithStats } from '$lib/shared/contracts';

	let {
		languageSlug = null,
		languages = [],
		calendar,
		isRemoteReadOnly = false,
		onChanged
	}: {
		languageSlug?: string | null;
		languages?: LanguageWithStats[];
		calendar: CalendarOverviewData;
		isRemoteReadOnly?: boolean;
		onChanged: () => void;
	} = $props();

	const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const now = new Date();
	let viewYear = $state(now.getFullYear());
	let viewMonth = $state(now.getMonth()); // 0-indexed

	// Quick forms
	let eventTitle = $state('');
	let eventDate = $state(new Date().toISOString().slice(0, 10));
	let eventTime = $state('18:00');
	let eventDuration = $state('45');
	let eventLang = $state('');

	let schedTitle = $state('');
	let schedActivity = $state('flashcards');
	let schedFreq = $state<'daily' | 'weekly'>('weekly');
	let schedDays = $state<number[]>([1, 3, 5]);
	let schedTime = $state('08:30');
	let schedDuration = $state('30');
	let schedLang = $state('');

	let busy = $state(false);
	let error = $state<string | null>(null);
	let notificationStatus = $state<string | null>(null);

	const monthLabel = $derived(
		new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
	);

	type DayCell = {
		dateIso: string;
		dayNum: number;
		inMonth: boolean;
		entries: { id: string; label: string; kind: 'event' | 'schedule' | 'task' }[];
	};

	const monthCells = $derived.by<DayCell[]>(() => {
		const firstOfMonth = new Date(viewYear, viewMonth, 1);
		const startOffset = firstOfMonth.getDay();
		const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
		const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

		const cells: DayCell[] = [];
		for (let i = 0; i < totalCells; i++) {
			const dateObj = new Date(viewYear, viewMonth, 1 - startOffset + i);
			const y = dateObj.getFullYear();
			const m = String(dateObj.getMonth() + 1).padStart(2, '0');
			const d = String(dateObj.getDate()).padStart(2, '0');
			const dateIso = `${y}-${m}-${d}`;
			const dow = dateObj.getDay();
			const entries: DayCell['entries'] = [];

			for (const sched of calendar.schedules) {
				if (!sched.isActive) continue;
				if (sched.rule.frequency === 'daily' || sched.rule.daysOfWeek.includes(dow)) {
					entries.push({
						id: `s-${sched.id}-${dateIso}`,
						label: `${sched.startTimeHhmm} ${sched.title}`,
						kind: 'schedule'
					});
				}
			}

			for (const ev of calendar.events) {
				const evIso = new Date(ev.startsAt).toISOString().slice(0, 10);
				if (evIso === dateIso) {
					entries.push({
						id: `e-${ev.id}`,
						label: ev.title,
						kind: 'event'
					});
				}
			}

			for (const task of calendar.tasks) {
				if (task.isCompleted || !task.dueAt) continue;
				const dueIso = new Date(task.dueAt).toISOString().slice(0, 10);
				if (dueIso === dateIso) {
					entries.push({
						id: `t-${task.id}`,
						label: `Task: ${task.title}`,
						kind: 'task'
					});
				}
			}

			cells.push({
				dateIso,
				dayNum: dateObj.getDate(),
				inMonth: dateObj.getMonth() === viewMonth,
				entries: entries.slice(0, 4)
			});
		}
		return cells;
	});

	function shiftMonth(delta: number): void {
		const next = new Date(viewYear, viewMonth + delta, 1);
		viewYear = next.getFullYear();
		viewMonth = next.getMonth();
	}

	function toggleWeekday(day: number): void {
		if (schedDays.includes(day)) {
			schedDays = schedDays.filter((d) => d !== day);
		} else {
			schedDays = [...schedDays, day].sort();
		}
	}

	async function enableNotifications(): Promise<void> {
		if (typeof window === 'undefined' || !('Notification' in window)) {
			notificationStatus = 'Browser notifications are not supported on this device.';
			return;
		}
		const permission = await Notification.requestPermission();
		notificationStatus =
			permission === 'granted'
				? 'Study reminders enabled for this browser.'
				: 'Browser notifications were not granted; in-app reminder banners remain active.';
	}

	async function handleCreateEvent(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!eventTitle.trim() || !eventDate || busy || isRemoteReadOnly) return;
		busy = true;
		error = null;
		try {
			const startsAt = Date.parse(`${eventDate}T${eventTime || '18:00'}:00`);
			await createStudyEvent({
				languageSlug: languageSlug ?? (eventLang || null),
				title: eventTitle.trim(),
				startsAt,
				durationMinutes: Math.max(5, Number(eventDuration) || 45),
				notes: null
			});
			eventTitle = '';
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to add study session.';
		} finally {
			busy = false;
		}
	}

	async function handleCreateSchedule(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!schedTitle.trim() || busy || isRemoteReadOnly) return;
		busy = true;
		error = null;
		try {
			await createStudySchedule({
				languageSlug: languageSlug ?? (schedLang || null),
				title: schedTitle.trim(),
				activityType: schedActivity,
				frequency: schedFreq,
				daysOfWeek: schedFreq === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : schedDays.length ? schedDays : [1, 3, 5],
				startTimeHhmm: schedTime || '08:30',
				durationMinutes: Math.max(5, Number(schedDuration) || 30),
				reminderEnabled: true
			});
			schedTitle = '';
			onChanged();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unable to add recurring routine.';
		} finally {
			busy = false;
		}
	}

	async function handleSnoozeReminder(taskId: string, minutes: number): Promise<void> {
		if (isRemoteReadOnly || busy) return;
		busy = true;
		try {
			await updateStudyTask(taskId, { snoozeMinutes: minutes });
			onChanged();
		} finally {
			busy = false;
		}
	}

	async function handleCompleteReminder(taskId: string): Promise<void> {
		if (isRemoteReadOnly || busy) return;
		busy = true;
		try {
			await updateStudyTask(taskId, { isCompleted: true });
			onChanged();
		} finally {
			busy = false;
		}
	}
</script>

{#if error}
	<div class="status-banner error" role="alert">{error}</div>
{/if}

{#if notificationStatus}
	<div class="status-banner" role="status">{notificationStatus}</div>
{/if}

{#if calendar.activeReminders.length > 0}
	<div class="prompt-banner" role="status">
		<div>
			<strong>Due study reminders ({calendar.activeReminders.length})</strong>
			<span>
				{calendar.activeReminders.map((t) => t.title).slice(0, 3).join(' · ')}
			</span>
		</div>
		{#if !isRemoteReadOnly}
			<div class="prompt-actions">
				{#each calendar.activeReminders.slice(0, 2) as rem}
					<button type="button" class="secondary-button" onclick={() => void handleSnoozeReminder(rem.id, 30)}>
						Snooze "{rem.title}" 30m
					</button>
					<button type="button" class="button" onclick={() => void handleCompleteReminder(rem.id)}>
						Done
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}

<div class="kanban-controls">
	<div class="filter-bar">
		<button type="button" class="secondary-button" onclick={() => shiftMonth(-1)}>← Prev</button>
		<strong style="font-family: var(--font-sans); font-size: 16px; min-width: 150px; text-align: center;">
			{monthLabel}
		</strong>
		<button type="button" class="secondary-button" onclick={() => shiftMonth(1)}>Next →</button>
	</div>
	<button type="button" class="secondary-button" onclick={enableNotifications}>Enable Browser Reminders</button>
</div>

<div class="calendar-grid" aria-label={`Study calendar for ${monthLabel}`}>
	{#each weekdays as day}
		<div class="calendar-week">{day}</div>
	{/each}
	{#each monthCells as cell}
		<div class="calendar-day" class:outside-month={!cell.inMonth}>
			<span>{cell.dayNum}</span>
			{#each cell.entries as item}
				<em class={`cal-pill cal-${item.kind}`} dir="auto">{item.label}</em>
			{/each}
		</div>
	{/each}
</div>

<div class="form-row-2" style="margin-top: 22px; align-items: start;">
	<section class="panel form-stack">
		<p class="eyebrow">Recurring Routines</p>
		<h3>Study schedules</h3>
		{#if !isRemoteReadOnly}
			<form class="form-stack" onsubmit={handleCreateSchedule}>
				<label class="field">
					<span>Routine Title</span>
					<input type="text" dir="auto" required placeholder="Morning FSRS Review" bind:value={schedTitle} />
				</label>
				<div class="form-row-2">
					<label class="field">
						<span>Frequency</span>
						<select bind:value={schedFreq}>
							<option value="daily">Daily</option>
							<option value="weekly">Selected Weekdays</option>
						</select>
					</label>
					<label class="field">
						<span>Start Time</span>
						<input type="time" bind:value={schedTime} />
					</label>
				</div>
				{#if schedFreq === 'weekly'}
					<div class="swatch-row">
						{#each weekdays as label, idx}
							<button
								type="button"
								class="swatch-button"
								class:selected={schedDays.includes(idx)}
								onclick={() => toggleWeekday(idx)}
							>
								{label}
							</button>
						{/each}
					</div>
				{/if}
				<div class="form-row-2">
					<label class="field">
						<span>Duration (min)</span>
						<input type="number" min="5" max="300" bind:value={schedDuration} />
					</label>
					{#if !languageSlug && languages.length > 0}
						<label class="field">
							<span>Language</span>
							<select bind:value={schedLang}>
								<option value="">All / Global</option>
								{#each languages as lang}
									<option value={lang.slug}>{lang.name}</option>
								{/each}
							</select>
						</label>
					{/if}
				</div>
				<button type="submit" class="button" disabled={busy}>Add Recurring Routine</button>
			</form>
		{/if}

		{#if calendar.schedules.length > 0}
			<ul class="resource-list" style="margin-top: 12px;">
				{#each calendar.schedules as sched}
					<li>
						<div class="resource-item-head">
							<strong dir="auto">{sched.title}</strong>
							{#if !isRemoteReadOnly}
								<button
									type="button"
									class="text-button"
									onclick={async () => {
										await deleteStudySchedule(sched.id);
										onChanged();
									}}
								>
									Delete
								</button>
							{/if}
						</div>
						<p>
							{sched.rule.frequency === 'daily'
								? 'Daily'
								: sched.rule.daysOfWeek.map((d) => weekdays[d]).join(', ')}
							· {sched.startTimeHhmm} ({sched.durationMinutes} min){#if sched.languageSlug} · {sched.languageSlug}{/if}
						</p>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="panel form-stack">
		<p class="eyebrow">One-Off Sessions</p>
		<h3>Scheduled events</h3>
		{#if !isRemoteReadOnly}
			<form class="form-stack" onsubmit={handleCreateEvent}>
				<label class="field">
					<span>Session Title</span>
					<input type="text" dir="auto" required placeholder="Russian Tutor Conversation" bind:value={eventTitle} />
				</label>
				<div class="form-row-2">
					<label class="field">
						<span>Date</span>
						<input type="date" required bind:value={eventDate} />
					</label>
					<label class="field">
						<span>Time</span>
						<input type="time" bind:value={eventTime} />
					</label>
				</div>
				<div class="form-row-2">
					<label class="field">
						<span>Duration (min)</span>
						<input type="number" min="5" max="480" bind:value={eventDuration} />
					</label>
					{#if !languageSlug && languages.length > 0}
						<label class="field">
							<span>Language</span>
							<select bind:value={eventLang}>
								<option value="">Global</option>
								{#each languages as lang}
									<option value={lang.slug}>{lang.name}</option>
								{/each}
							</select>
						</label>
					{/if}
				</div>
				<button type="submit" class="button" disabled={busy}>Schedule Session</button>
			</form>
		{/if}

		{#if calendar.events.length > 0}
			<ul class="resource-list" style="margin-top: 12px;">
				{#each calendar.events as ev}
					<li>
						<div class="resource-item-head">
							<strong dir="auto">{ev.title}</strong>
							{#if !isRemoteReadOnly}
								<button
									type="button"
									class="text-button"
									onclick={async () => {
										await deleteStudyEvent(ev.id);
										onChanged();
									}}
								>
									Delete
								</button>
							{/if}
						</div>
						<p>
							{new Date(ev.startsAt).toLocaleString(undefined, {
								month: 'short',
								day: 'numeric',
								hour: '2-digit',
								minute: '2-digit'
							})} · {ev.durationMinutes} min{#if ev.languageSlug} · {ev.languageSlug}{/if}
						</p>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>
