import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { CalendarEntityNotFoundError } from '$lib/server/services/CalendarService';
import { studyScheduleUpdateSchema } from '$lib/shared/schemas';

export async function PATCH({ params, request }: { params: { id: string }; request: Request }) {
	try {
		const raw = await request.json();
		const parsed = studyScheduleUpdateSchema.safeParse(raw);
		if (!parsed.success) {
			return json(
				{ code: 'INVALID_SCHEDULE_UPDATE', message: parsed.error.issues[0]?.message ?? 'Invalid schedule update.' },
				{ status: 400 }
			);
		}
		const { calendarService } = await getContainer();
		const schedule = await calendarService.updateSchedule(params.id, parsed.data);
		return json({ schedule });
	} catch (error) {
		if (error instanceof CalendarEntityNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}

export async function DELETE({ params }: { params: { id: string } }) {
	try {
		const { calendarService } = await getContainer();
		await calendarService.deleteSchedule(params.id);
		return json({ ok: true });
	} catch (error) {
		if (error instanceof CalendarEntityNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
