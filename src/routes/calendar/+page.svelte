<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import AppSidebar from '$lib/client/ui/AppSidebar.svelte';
	import StudyCalendarView from '$lib/client/ui/StudyCalendarView.svelte';
	import TasksBoard from '$lib/client/ui/TasksBoard.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<main class="shell">
	<AppSidebar vaultStatus={data.vaultStatus} />

	<section class="workspace">
		<header class="page-header" style="margin-bottom: 24px;">
			<div>
				<p class="eyebrow">Across all languages</p>
				<h1 class="handwriting-accent">Global study calendar</h1>
				<p class="lede">Plan recurring routines, scheduled sessions, and reminders across all active language notebooks.</p>
			</div>
		</header>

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
	</section>
</main>
