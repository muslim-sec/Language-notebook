import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { VocabularyNotFoundError } from '$lib/server/services/VocabularyService';
import { vocabularyUpdateSchema } from '$lib/shared/schemas';

export async function PATCH({ params, request }: { params: { id: string }; request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vocabularyUpdateSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_VOCABULARY', message: 'Please check the vocabulary fields.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	try {
		const { vocabularyService } = await getContainer();
		const item = await vocabularyService.updateItem(params.id, parsed.data);
		return json({ item });
	} catch (error) {
		if (error instanceof VocabularyNotFoundError) {
			return json({ code: 'VOCABULARY_NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}

export async function DELETE({ params }: { params: { id: string } }) {
	try {
		const { vocabularyService } = await getContainer();
		await vocabularyService.deleteItem(params.id);
		return json({ deleted: true });
	} catch (error) {
		if (error instanceof VocabularyNotFoundError) {
			return json({ code: 'VOCABULARY_NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
