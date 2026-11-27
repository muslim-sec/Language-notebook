import type {
	ApiError,
	FlashcardDeckResponse,
	FlashcardQueueItem,
	FlashcardRating,
	FlashcardReviewResult,
	VocabularyItemType
} from '$lib/shared/contracts';

async function parseError(response: Response, fallback: string): Promise<Error> {
	try {
		const payload = (await response.json()) as Partial<ApiError>;
		return new Error(payload.message ?? fallback);
	} catch {
		return new Error(fallback);
	}
}

export async function fetchFlashcardDeck(
	filters: {
		languageSlug?: string;
		level?: string;
		tag?: string;
		itemType?: VocabularyItemType;
		dueOnly?: boolean;
		includeSuspended?: boolean;
	} = {},
	fetcher: typeof fetch = fetch
): Promise<FlashcardDeckResponse> {
	const params = new URLSearchParams();
	if (filters.languageSlug) params.set('language', filters.languageSlug);
	if (filters.level) params.set('level', filters.level);
	if (filters.tag) params.set('tag', filters.tag);
	if (filters.itemType) params.set('itemType', filters.itemType);
	if (filters.dueOnly === false) params.set('dueOnly', 'false');
	if (filters.includeSuspended) params.set('includeSuspended', 'true');

	const response = await fetcher(`/api/flashcards?${params.toString()}`);
	if (!response.ok) throw await parseError(response, 'Unable to load flashcards.');
	return (await response.json()) as FlashcardDeckResponse;
}

export async function submitFlashcardReview(
	flashcardId: string,
	rating: FlashcardRating,
	fetcher: typeof fetch = fetch
): Promise<FlashcardReviewResult> {
	const response = await fetcher(`/api/flashcards/${encodeURIComponent(flashcardId)}/review`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ rating })
	});
	if (!response.ok) throw await parseError(response, 'Unable to save review.');
	return (await response.json()) as FlashcardReviewResult;
}

export async function setFlashcardSuspended(
	flashcardId: string,
	suspended: boolean,
	fetcher: typeof fetch = fetch
): Promise<FlashcardQueueItem> {
	const response = await fetcher(`/api/flashcards/${encodeURIComponent(flashcardId)}/suspend`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ suspended })
	});
	if (!response.ok) throw await parseError(response, 'Unable to update card status.');
	const data = (await response.json()) as { card: FlashcardQueueItem };
	return data.card;
}
