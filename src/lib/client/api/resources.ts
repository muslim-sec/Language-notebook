import type { ApiError, LanguageResource, StickyNote } from '$lib/shared/contracts';
import type {
	ResourceCreateInput,
	StickyNoteCreateInput,
	StickyNoteUpdateInput
} from '$lib/shared/schemas';

async function parseError(response: Response, fallback: string): Promise<Error> {
	try {
		const payload = (await response.json()) as Partial<ApiError>;
		return new Error(payload.message ?? fallback);
	} catch {
		return new Error(fallback);
	}
}

export async function createLanguageResource(
	input: Omit<ResourceCreateInput, 'tags'> & { tags?: string[] },
	fetcher: typeof fetch = fetch
): Promise<LanguageResource> {
	const response = await fetcher('/api/resources', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ tags: input.tags ?? [], ...input })
	});
	if (!response.ok) throw await parseError(response, 'Unable to save resource.');
	const data = (await response.json()) as { resource: LanguageResource };
	return data.resource;
}

export async function deleteLanguageResource(id: string, fetcher: typeof fetch = fetch): Promise<void> {
	const response = await fetcher(`/api/resources/${encodeURIComponent(id)}`, { method: 'DELETE' });
	if (!response.ok) throw await parseError(response, 'Unable to delete resource.');
}

export async function createStickyNote(
	input: Omit<StickyNoteCreateInput, 'body' | 'colorToken' | 'isPinned'> &
		Partial<Pick<StickyNoteCreateInput, 'body' | 'colorToken' | 'isPinned'>>,
	fetcher: typeof fetch = fetch
): Promise<StickyNote> {
	const response = await fetcher('/api/sticky-notes', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ body: '', colorToken: 'sage', isPinned: false, ...input })
	});
	if (!response.ok) throw await parseError(response, 'Unable to create sticky note.');
	const data = (await response.json()) as { stickyNote: StickyNote };
	return data.stickyNote;
}

export async function updateStickyNote(
	id: string,
	patch: StickyNoteUpdateInput,
	fetcher: typeof fetch = fetch
): Promise<StickyNote> {
	const response = await fetcher(`/api/sticky-notes/${encodeURIComponent(id)}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(patch)
	});
	if (!response.ok) throw await parseError(response, 'Unable to update sticky note.');
	const data = (await response.json()) as { stickyNote: StickyNote };
	return data.stickyNote;
}

export async function deleteStickyNote(id: string, fetcher: typeof fetch = fetch): Promise<void> {
	const response = await fetcher(`/api/sticky-notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
	if (!response.ok) throw await parseError(response, 'Unable to delete sticky note.');
}
