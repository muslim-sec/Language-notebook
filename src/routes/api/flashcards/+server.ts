import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import type { VocabularyItemType } from '$lib/shared/contracts';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language')?.trim().toLowerCase() || undefined;
	const level = url.searchParams.get('level')?.trim() || undefined;
	const tag = url.searchParams.get('tag')?.trim() || undefined;
	const rawType = url.searchParams.get('itemType')?.trim();
	const itemType: VocabularyItemType | undefined =
		rawType === 'word' || rawType === 'idiom' ? rawType : undefined;
	const dueOnly = url.searchParams.get('dueOnly') !== 'false';
	const includeSuspended = url.searchParams.get('includeSuspended') === 'true';

	const { fsrsService } = await getContainer();
	const deck = await fsrsService.getDeck({
		languageSlug,
		level,
		tag,
		itemType,
		dueOnly,
		includeSuspended
	});
	return json(deck);
}
