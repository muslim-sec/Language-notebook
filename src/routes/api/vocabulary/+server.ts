import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { vocabularyCreateSchema } from '$lib/shared/schemas';
import type { VocabularyItemType } from '$lib/shared/contracts';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language');
	if (!languageSlug) {
		return json({ code: 'MISSING_LANGUAGE', message: 'Query parameter "language" is required.' }, { status: 400 });
	}
	const rawType = url.searchParams.get('itemType');
	const itemType: VocabularyItemType | undefined =
		rawType === 'word' || rawType === 'idiom' ? rawType : undefined;

	const { vocabularyService } = await getContainer();
	const result = await vocabularyService.listForLanguage(languageSlug, {
		itemType,
		classificationId: url.searchParams.get('classificationId') || undefined,
		cefrLevel: url.searchParams.get('cefrLevel') || undefined,
		tag: url.searchParams.get('tag') || undefined,
		search: url.searchParams.get('search') || undefined
	});
	return json(result);
}

export async function POST({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vocabularyCreateSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_VOCABULARY', message: 'Please check the vocabulary fields.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	const { vocabularyService } = await getContainer();
	const item = await vocabularyService.createItem(parsed.data);
	return json({ item }, { status: 201 });
}
