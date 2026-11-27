import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { CalendarEntityNotFoundError } from '$lib/server/services/CalendarService';

export async function DELETE({ params }: { params: { id: string } }) {
	try {
		const { calendarService } = await getContainer();
		await calendarService.deleteEvent(params.id);
		return json({ ok: true });
	} catch (error) {
		if (error instanceof CalendarEntityNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
