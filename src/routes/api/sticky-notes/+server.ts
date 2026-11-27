import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { ResourceNotFoundError } from '$lib/server/services/ResourceService';
import { stickyNoteCreateSchema } from '$lib/shared/schemas';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language')?.trim().toLowerCase() || null;
	const { resourceService } = await getContainer();
	const stickyNotes = await resourceService.listStickyNotes(languageSlug);
	return json({ stickyNotes });
}

export async function POST({ request }: { request: Request }) {
	try {
		const raw = await request.json();
		const parsed = stickyNoteCreateSchema.safeParse(raw);
		if (!parsed.success) {
			return json(
				{ code: 'INVALID_STICKY_NOTE', message: parsed.error.issues[0]?.message ?? 'Invalid sticky note.' },
				{ status: 400 }
			);
		}
		const { resourceService } = await getContainer();
		const stickyNote = await resourceService.createStickyNote(parsed.data);
		return json({ stickyNote }, { status: 201 });
	} catch (error) {
		if (error instanceof ResourceNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
