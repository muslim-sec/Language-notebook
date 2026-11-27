import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { searchQuerySchema } from '$lib/shared/schemas';

export async function GET({ url }: { url: URL }) {
	const raw = {
		q: url.searchParams.get('q') ?? '',
		language: url.searchParams.get('language') || undefined,
		scope: url.searchParams.get('scope') || undefined,
		limit: url.searchParams.get('limit') || undefined
	};
	const parsed = searchQuerySchema.safeParse(raw);
	if (!parsed.success) {
		return json({ results: [] });
	}
	const { searchService } = await getContainer();
	const results = await searchService.search(parsed.data);
	return json({ results });
}
