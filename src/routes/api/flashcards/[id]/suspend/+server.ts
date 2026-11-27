import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { FlashcardNotFoundError } from '$lib/server/services/FsrsService';
import { flashcardSuspendSchema } from '$lib/shared/schemas';

export async function PATCH({ params, request }: { params: { id: string }; request: Request }) {
	try {
		const raw = await request.json();
		const parsed = flashcardSuspendSchema.safeParse(raw);
		if (!parsed.success) {
			return json(
				{ code: 'INVALID_SUSPEND', message: parsed.error.issues[0]?.message ?? 'Invalid suspend payload.' },
				{ status: 400 }
			);
		}
		const { fsrsService } = await getContainer();
		const card = await fsrsService.toggleSuspended(params.id, parsed.data.suspended);
		return json({ card });
	} catch (error) {
		if (error instanceof FlashcardNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
