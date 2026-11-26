import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { classificationCreateSchema } from '$lib/shared/schemas';

export async function POST({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = classificationCreateSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_CLASSIFICATION', message: 'Please enter a valid classification name.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	const { vocabularyService } = await getContainer();
	const classification = await vocabularyService.createClassification(parsed.data);
	return json({ classification }, { status: 201 });
}

export async function DELETE({ url }: { url: URL }) {
	const id = url.searchParams.get('id');
	if (!id) {
		return json({ code: 'MISSING_ID', message: 'Classification id is required.' }, { status: 400 });
	}
	const { vocabularyService } = await getContainer();
	const deleted = await vocabularyService.deleteClassification(id);
	return json({ deleted });
}
