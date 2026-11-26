import type {
	ApiError,
	Classification,
	VocabImportPreviewItem,
	VocabImportResolutionAction,
	VocabularyItem,
	VocabularyItemType
} from '$lib/shared/contracts';
import type { ClassificationCreateInput, VocabularyCreateInput, VocabularyUpdateInput } from '$lib/shared/schemas';

export class VocabularyApiError extends Error {
	constructor(
		public readonly code: string,
		message: string,
		public readonly status: number
	) {
		super(message);
	}
}

async function parseError(response: Response, fallback: string): Promise<VocabularyApiError> {
	const payload = (await response.json().catch(() => null)) as ApiError | null;
	return new VocabularyApiError(payload?.code ?? 'VOCABULARY_ERROR', payload?.message ?? fallback, response.status);
}

export async function fetchVocabulary(
	languageSlug: string,
	filters: { itemType?: VocabularyItemType; classificationId?: string; cefrLevel?: string; search?: string } = {},
	fetcher: typeof fetch = fetch
): Promise<{ items: VocabularyItem[]; classifications: Classification[] }> {
	const params = new URLSearchParams({ language: languageSlug });
	if (filters.itemType) params.set('itemType', filters.itemType);
	if (filters.classificationId) params.set('classificationId', filters.classificationId);
	if (filters.cefrLevel) params.set('cefrLevel', filters.cefrLevel);
	if (filters.search) params.set('search', filters.search);
	const response = await fetcher(`/api/vocabulary?${params.toString()}`);
	if (!response.ok) throw await parseError(response, 'Could not load vocabulary.');
	return (await response.json()) as { items: VocabularyItem[]; classifications: Classification[] };
}

export async function createVocabularyItem(
	input: VocabularyCreateInput,
	fetcher: typeof fetch = fetch
): Promise<VocabularyItem> {
	const response = await fetcher('/api/vocabulary', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(input)
	});
	if (!response.ok) throw await parseError(response, 'Could not save vocabulary item.');
	const data = (await response.json()) as { item: VocabularyItem };
	return data.item;
}

export async function updateVocabularyItem(
	id: string,
	patch: VocabularyUpdateInput,
	fetcher: typeof fetch = fetch
): Promise<VocabularyItem> {
	const response = await fetcher(`/api/vocabulary/${encodeURIComponent(id)}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(patch)
	});
	if (!response.ok) throw await parseError(response, 'Could not update vocabulary item.');
	const data = (await response.json()) as { item: VocabularyItem };
	return data.item;
}

export async function deleteVocabularyItem(id: string, fetcher: typeof fetch = fetch): Promise<void> {
	const response = await fetcher(`/api/vocabulary/${encodeURIComponent(id)}`, { method: 'DELETE' });
	if (!response.ok) throw await parseError(response, 'Could not delete vocabulary item.');
}

export async function createClassification(
	input: ClassificationCreateInput,
	fetcher: typeof fetch = fetch
): Promise<Classification> {
	const response = await fetcher('/api/vocabulary/classifications', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(input)
	});
	if (!response.ok) throw await parseError(response, 'Could not create classification.');
	const data = (await response.json()) as { classification: Classification };
	return data.classification;
}

export async function uploadVocabularyAudio(
	languageSlug: string,
	file: File,
	fetcher: typeof fetch = fetch
): Promise<string> {
	const form = new FormData();
	form.set('languageSlug', languageSlug);
	form.set('audio', file);
	const response = await fetcher('/api/vocabulary/audio', { method: 'POST', body: form });
	if (!response.ok) throw await parseError(response, 'Could not upload audio clip.');
	const data = (await response.json()) as { audioPath: string };
	return data.audioPath;
}

export async function previewVocabularyImport(
	languageSlug: string,
	format: 'csv' | 'md',
	content: string,
	fetcher: typeof fetch = fetch
): Promise<VocabImportPreviewItem[]> {
	const response = await fetcher('/api/vocabulary/import', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ languageSlug, format, content, mode: 'preview' })
	});
	if (!response.ok) throw await parseError(response, 'Could not parse import file.');
	const data = (await response.json()) as { items: VocabImportPreviewItem[] };
	return data.items;
}

export async function commitVocabularyImport(
	languageSlug: string,
	format: 'csv' | 'md',
	content: string,
	resolutions: Record<string, VocabImportResolutionAction>,
	fetcher: typeof fetch = fetch
): Promise<{ created: number; updated: number; skipped: number }> {
	const response = await fetcher('/api/vocabulary/import', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ languageSlug, format, content, mode: 'commit', resolutions })
	});
	if (!response.ok) throw await parseError(response, 'Could not import vocabulary.');
	const data = (await response.json()) as { summary: { created: number; updated: number; skipped: number } };
	return data.summary;
}
