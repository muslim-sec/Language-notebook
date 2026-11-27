import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { CalendarEntityNotFoundError } from '$lib/server/services/CalendarService';
import { studyTaskUpdateSchema } from '$lib/shared/schemas';

export async function PATCH({ params, request }: { params: { id: string }; request: Request }) {
	try {
		const raw = await request.json();
		const parsed = studyTaskUpdateSchema.safeParse(raw);
		if (!parsed.success) {
			return json(
				{ code: 'INVALID_TASK_UPDATE', message: parsed.error.issues[0]?.message ?? 'Invalid task update.' },
				{ status: 400 }
			);
		}
		const { calendarService } = await getContainer();
		const task = await calendarService.updateTask(params.id, parsed.data);
		return json({ task });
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
		await calendarService.deleteTask(params.id);
		return json({ ok: true });
	} catch (error) {
		if (error instanceof CalendarEntityNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
