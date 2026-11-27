import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { FlashcardNotFoundError } from '$lib/server/services/FsrsService';
import { flashcardReviewSchema } from '$lib/shared/schemas';

export async function POST({ params, request }: { params: { id: string }; request: Request }) {
	try {
		const raw = await request.json();
		const parsed = flashcardReviewSchema.safeParse(raw);
		if (!parsed.success) {
			return json(
				{ code: 'INVALID_REVIEW', message: parsed.error.issues[0]?.message ?? 'Invalid review rating.' },
				{ status: 400 }
			);
		}
		const { fsrsService } = await getContainer();
		const result = await fsrsService.submitReview(params.id, parsed.data.rating);
		return json(result);
	} catch (error) {
		if (error instanceof FlashcardNotFoundError) {
			return json({ code: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
