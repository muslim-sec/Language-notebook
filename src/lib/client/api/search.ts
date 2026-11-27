import type { SearchResultItem } from '$lib/shared/contracts';

export async function searchWorkspace(
	query: string,
	options: { languageSlug?: string; scope?: 'all' | 'docs' | 'vocab'; limit?: number } = {},
	fetcher: typeof fetch = fetch
): Promise<SearchResultItem[]> {
	const trimmed = query.trim();
	if (!trimmed) return [];
	const params = new URLSearchParams({ q: trimmed });
	if (options.languageSlug) params.set('language', options.languageSlug);
	if (options.scope) params.set('scope', options.scope);
	if (options.limit) params.set('limit', String(options.limit));

	const response = await fetcher(`/api/search?${params.toString()}`);
	if (!response.ok) return [];
	const data = (await response.json()) as { results?: SearchResultItem[] };
	return data.results ?? [];
}
