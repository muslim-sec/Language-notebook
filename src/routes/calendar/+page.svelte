<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import StudyCalendarView from '$lib/client/ui/StudyCalendarView.svelte';
	import TasksBoard from '$lib/client/ui/TasksBoard.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<main class="simple-page global-calendar">
	<a href="/">← Dashboard</a>
	<p class="eyebrow">Across all languages</p>
	<h1 class="handwriting-accent">Global study calendar</h1>
	<p>Plan recurring routines, scheduled sessions, and reminders across all active language notebooks.</p>

	<StudyCalendarView
		languages={data.languages}
		calendar={data.calendar}
		isRemoteReadOnly={data.isRemoteReadOnly}
		onChanged={() => void invalidateAll()}
	/>

	<section style="margin-top: 36px;">
		<p class="eyebrow">Action List</p>
		<h2 style="margin-bottom: 16px;">Study tasks & reminders</h2>
		<TasksBoard
			tasks={data.calendar.tasks}
			isRemoteReadOnly={data.isRemoteReadOnly}
			onChanged={() => void invalidateAll()}
		/>
	</section>
</main>
