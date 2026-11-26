import type { ApiError, Language, LanguageWithStats } from '$lib/shared/contracts';
import type { LanguageInput, LanguageUpdateInput } from '$lib/shared/schemas';

export class LanguageApiError extends Error {
	constructor(
		public readonly code: string,
		message: string,
		public readonly status: number
	) {
		super(message);
	}
}

async function parseError(response: Response, fallback: string): Promise<LanguageApiError> {
	const payload = (await response.json().catch(() => null)) as ApiError | null;
	return new LanguageApiError(payload?.code ?? 'REQUEST_FAILED', payload?.message ?? fallback, response.status);
}

export async function listLanguages(includeArchived = false, fetcher: typeof fetch = fetch): Promise<LanguageWithStats[]> {
	const suffix = includeArchived ? '?includeArchived=true' : '';
	const response = await fetcher(`/api/languages${suffix}`);
	if (!response.ok) throw await parseError(response, 'Could not load languages.');
	const data = (await response.json()) as { languages: LanguageWithStats[] };
	return data.languages;
}

export async function createLanguage(input: LanguageInput, fetcher: typeof fetch = fetch): Promise<Language> {
	const response = await fetcher('/api/languages', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(input)
	});
	if (!response.ok) throw await parseError(response, 'Could not create language.');
	const data = (await response.json()) as { language: Language };
	return data.language;
}

export async function updateLanguage(
	slug: string,
	patch: LanguageUpdateInput,
	fetcher: typeof fetch = fetch
): Promise<Language> {
	const response = await fetcher(`/api/languages/${encodeURIComponent(slug)}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(patch)
	});
	if (!response.ok) throw await parseError(response, 'Could not update language.');
	const data = (await response.json()) as { language: Language };
	return data.language;
}

export async function deleteLanguage(slug: string, fetcher: typeof fetch = fetch): Promise<void> {
	const response = await fetcher(`/api/languages/${encodeURIComponent(slug)}`, {
		method: 'DELETE'
	});
	if (!response.ok) throw await parseError(response, 'Could not delete language.');
}
