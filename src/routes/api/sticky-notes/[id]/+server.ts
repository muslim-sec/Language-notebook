import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { ResourceNotFoundError } from '$lib/server/services/ResourceService';
import { stickyNoteUpdateSchema } from '$lib/shared/schemas';

export async function PATCH({ params, request }: { params: { id: string }; request: Request }) {
	try {
		const raw = await request.json();
		const parsed = stickyNoteUpdateSchema.safeParse(raw);
		if (!parsed.success) {
			return json(
				{ code: 'INVALID_STICKY_NOTE', message: parsed.error.issues[0]?.message ?? 'Invalid sticky note update.' },
				{ status: 400 }
			);
		}
		const { resourceService } = await getContainer();
		const stickyNote = await resourceService.updateStickyNote(params.id, parsed.data);
		return json({ stickyNote });
	} catch (error) {
		if (error instanceof ResourceNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}

export async function DELETE({ params }: { params: { id: string } }) {
	try {
		const { resourceService } = await getContainer();
		await resourceService.deleteStickyNote(params.id);
		return json({ ok: true });
	} catch (error) {
		if (error instanceof ResourceNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
