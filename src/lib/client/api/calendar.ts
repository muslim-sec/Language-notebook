import type { ApiError, CalendarOverviewData, StudyEvent, StudySchedule, StudyTask } from '$lib/shared/contracts';
import type {
	StudyEventCreateInput,
	StudyScheduleCreateInput,
	StudyScheduleUpdateInput,
	StudyTaskCreateInput,
	StudyTaskUpdateInput
} from '$lib/shared/schemas';

async function parseError(response: Response, fallback: string): Promise<Error> {
	try {
		const payload = (await response.json()) as Partial<ApiError>;
		return new Error(payload.message ?? fallback);
	} catch {
		return new Error(fallback);
	}
}

export async function fetchCalendarOverview(
	languageSlug?: string,
	fetcher: typeof fetch = fetch
): Promise<CalendarOverviewData> {
	const params = languageSlug ? `?language=${encodeURIComponent(languageSlug)}` : '';
	const response = await fetcher(`/api/calendar${params}`);
	if (!response.ok) throw await parseError(response, 'Unable to load calendar data.');
	return (await response.json()) as CalendarOverviewData;
}

export async function createStudyTask(
	input: Omit<StudyTaskCreateInput, 'kind' | 'tags'> & { tags?: string[] },
	fetcher: typeof fetch = fetch
): Promise<StudyTask> {
	const response = await fetcher('/api/calendar', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ kind: 'task', tags: input.tags ?? [], ...input })
	});
	if (!response.ok) throw await parseError(response, 'Unable to create task.');
	const data = (await response.json()) as { task: StudyTask };
	return data.task;
}

export async function updateStudyTask(
	id: string,
	patch: StudyTaskUpdateInput,
	fetcher: typeof fetch = fetch
): Promise<StudyTask> {
	const response = await fetcher(`/api/calendar/tasks/${encodeURIComponent(id)}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(patch)
	});
	if (!response.ok) throw await parseError(response, 'Unable to update task.');
	const data = (await response.json()) as { task: StudyTask };
	return data.task;
}

export async function deleteStudyTask(id: string, fetcher: typeof fetch = fetch): Promise<void> {
	const response = await fetcher(`/api/calendar/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
	if (!response.ok) throw await parseError(response, 'Unable to delete task.');
}

export async function createStudySchedule(
	input: Omit<StudyScheduleCreateInput, 'kind'>,
	fetcher: typeof fetch = fetch
): Promise<StudySchedule> {
	const response = await fetcher('/api/calendar', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ kind: 'schedule', ...input })
	});
	if (!response.ok) throw await parseError(response, 'Unable to create schedule.');
	const data = (await response.json()) as { schedule: StudySchedule };
	return data.schedule;
}

export async function updateStudySchedule(
	id: string,
	patch: StudyScheduleUpdateInput,
	fetcher: typeof fetch = fetch
): Promise<StudySchedule> {
	const response = await fetcher(`/api/calendar/schedules/${encodeURIComponent(id)}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(patch)
	});
	if (!response.ok) throw await parseError(response, 'Unable to update schedule.');
	const data = (await response.json()) as { schedule: StudySchedule };
	return data.schedule;
}

export async function deleteStudySchedule(id: string, fetcher: typeof fetch = fetch): Promise<void> {
	const response = await fetcher(`/api/calendar/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' });
	if (!response.ok) throw await parseError(response, 'Unable to delete schedule.');
}

export async function createStudyEvent(
	input: Omit<StudyEventCreateInput, 'kind'>,
	fetcher: typeof fetch = fetch
): Promise<StudyEvent> {
	const response = await fetcher('/api/calendar', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ kind: 'event', ...input })
	});
	if (!response.ok) throw await parseError(response, 'Unable to create study event.');
	const data = (await response.json()) as { event: StudyEvent };
	return data.event;
}

export async function deleteStudyEvent(id: string, fetcher: typeof fetch = fetch): Promise<void> {
	const response = await fetcher(`/api/calendar/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
	if (!response.ok) throw await parseError(response, 'Unable to delete study event.');
}
