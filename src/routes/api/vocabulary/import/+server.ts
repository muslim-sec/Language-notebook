import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { vocabImportRequestSchema } from '$lib/shared/schemas';

export async function POST({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vocabImportRequestSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_IMPORT', message: 'Please check the import payload.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	const { vocabularyService } = await getContainer();
	if (parsed.data.mode === 'preview') {
		const items = await vocabularyService.previewImport(parsed.data);
		return json({ items });
	}
	const summary = await vocabularyService.commitImport(parsed.data);
	return json({ summary });
}
