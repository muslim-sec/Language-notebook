import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language');
	if (!languageSlug) {
		return json({ code: 'MISSING_LANGUAGE', message: 'Query parameter "language" is required.' }, { status: 400 });
	}
	const level = url.searchParams.get('level') || undefined;
	const tag = url.searchParams.get('tag') || undefined;
	const overdueOnly = url.searchParams.get('overdue') === 'true';

	const { grammarKanbanService } = await getContainer();
	const board = await grammarKanbanService.getBoard(languageSlug, { level, tag, overdueOnly });
	return json({ board });
}
