import type { ApiError, GrammarKanbanBoardData, GrammarKanbanCard } from '$lib/shared/contracts';
import type { GrammarKanbanMoveInput } from '$lib/shared/schemas';

export class GrammarApiError extends Error {
	constructor(
		public readonly code: string,
		message: string,
		public readonly status: number
	) {
		super(message);
	}
}

async function parseError(response: Response, fallback: string): Promise<GrammarApiError> {
	const payload = (await response.json().catch(() => null)) as ApiError | null;
	return new GrammarApiError(payload?.code ?? 'GRAMMAR_ERROR', payload?.message ?? fallback, response.status);
}

export async function fetchGrammarBoard(
	languageSlug: string,
	filters: { level?: string; tag?: string; overdueOnly?: boolean } = {},
	fetcher: typeof fetch = fetch
): Promise<GrammarKanbanBoardData> {
	const params = new URLSearchParams({ language: languageSlug });
	if (filters.level) params.set('level', filters.level);
	if (filters.tag) params.set('tag', filters.tag);
	if (filters.overdueOnly) params.set('overdue', 'true');
	const response = await fetcher(`/api/grammar/kanban?${params.toString()}`);
	if (!response.ok) throw await parseError(response, 'Could not load grammar board.');
	const data = (await response.json()) as { board: GrammarKanbanBoardData };
	return data.board;
}

export async function moveGrammarLesson(
	documentId: string,
	input: GrammarKanbanMoveInput,
	fetcher: typeof fetch = fetch
): Promise<{ card: GrammarKanbanCard; promptPractice: boolean }> {
	const response = await fetcher(`/api/grammar/kanban/${encodeURIComponent(documentId)}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(input)
	});
	if (!response.ok) throw await parseError(response, 'Could not move grammar lesson.');
	return (await response.json()) as { card: GrammarKanbanCard; promptPractice: boolean };
}
