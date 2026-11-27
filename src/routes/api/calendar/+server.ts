import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { calendarCreateSchema } from '$lib/shared/schemas';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language')?.trim().toLowerCase() || undefined;
	const { calendarService } = await getContainer();
	const overview = await calendarService.getOverview(languageSlug);
	return json(overview);
}

export async function POST({ request }: { request: Request }) {
	const raw = await request.json();
	const parsed = calendarCreateSchema.safeParse(raw);
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_CALENDAR_ITEM', message: parsed.error.issues[0]?.message ?? 'Invalid calendar payload.' },
			{ status: 400 }
		);
	}

	const { calendarService } = await getContainer();
	const data = parsed.data;
	if (data.kind === 'task') {
		const task = await calendarService.createTask(data);
		return json({ task }, { status: 201 });
	}
	if (data.kind === 'schedule') {
		const schedule = await calendarService.createSchedule(data);
		return json({ schedule }, { status: 201 });
	}
	const event = await calendarService.createEvent(data);
	return json({ event }, { status: 201 });
}
