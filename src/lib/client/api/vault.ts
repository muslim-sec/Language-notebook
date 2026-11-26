import type {
	ApiError,
	VaultConflictPayload,
	VaultDocType,
	VaultDocumentDetail,
	VaultDocumentSummary,
	VaultSseEvent,
	VaultStatus
} from '$lib/shared/contracts';
import type { VaultDocCreateInput, VaultDocSaveInput } from '$lib/shared/schemas';

export class VaultApiError extends Error {
	constructor(
		public readonly code: string,
		message: string,
		public readonly status: number
	) {
		super(message);
	}
}

export class VaultConflictApiError extends VaultApiError {
	constructor(public readonly conflict: VaultConflictPayload) {
		super(conflict.code, conflict.message, 409);
	}
}

async function parseError(response: Response, fallback: string): Promise<VaultApiError> {
	const payload = (await response.json().catch(() => null)) as (ApiError & Partial<VaultConflictPayload>) | null;
	if (response.status === 409 && payload?.code === 'VAULT_CONFLICT' && typeof payload.diskContent === 'string') {
		return new VaultConflictApiError({
			code: 'VAULT_CONFLICT',
			message: payload.message,
			diskContent: payload.diskContent,
			diskSha256: payload.diskSha256 ?? '',
			diskMtimeMs: payload.diskMtimeMs ?? 0
		});
	}
	return new VaultApiError(payload?.code ?? 'VAULT_ERROR', payload?.message ?? fallback, response.status);
}

export async function getVaultStatus(fetcher: typeof fetch = fetch): Promise<VaultStatus> {
	const response = await fetcher('/api/vault/config');
	if (!response.ok) throw await parseError(response, 'Could not load vault status.');
	const data = (await response.json()) as { status: VaultStatus };
	return data.status;
}

export async function updateVaultRootPath(vaultRootPath: string | null, fetcher: typeof fetch = fetch): Promise<VaultStatus> {
	const response = await fetcher('/api/vault/config', {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ vaultRootPath })
	});
	if (!response.ok) throw await parseError(response, 'Could not update Obsidian vault folder.');
	const data = (await response.json()) as { status: VaultStatus };
	return data.status;
}

export async function triggerVaultReindex(fetcher: typeof fetch = fetch): Promise<VaultStatus> {
	const response = await fetcher('/api/vault/config', { method: 'POST' });
	if (!response.ok) throw await parseError(response, 'Could not re-index Obsidian vault.');
	const data = (await response.json()) as { status: VaultStatus };
	return data.status;
}

export async function listVaultDocs(
	params: { languageSlug?: string; docTypes?: VaultDocType[] } = {},
	fetcher: typeof fetch = fetch
): Promise<VaultDocumentSummary[]> {
	const search = new URLSearchParams();
	if (params.languageSlug) search.set('language', params.languageSlug);
	if (params.docTypes?.length) search.set('docTypes', params.docTypes.join(','));
	const query = search.toString();
	const response = await fetcher(`/api/vault/docs${query ? `?${query}` : ''}`);
	if (!response.ok) throw await parseError(response, 'Could not list Markdown documents.');
	const data = (await response.json()) as { documents: VaultDocumentSummary[] };
	return data.documents;
}

export async function getVaultDoc(id: string, fetcher: typeof fetch = fetch): Promise<VaultDocumentDetail> {
	const response = await fetcher(`/api/vault/docs/${encodeURIComponent(id)}`);
	if (!response.ok) throw await parseError(response, 'Could not load Markdown file.');
	const data = (await response.json()) as { document: VaultDocumentDetail };
	return data.document;
}

export async function createVaultDoc(input: VaultDocCreateInput, fetcher: typeof fetch = fetch): Promise<VaultDocumentDetail> {
	const response = await fetcher('/api/vault/docs', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(input)
	});
	if (!response.ok) throw await parseError(response, 'Could not create Markdown file.');
	const data = (await response.json()) as { document: VaultDocumentDetail };
	return data.document;
}

export async function saveVaultDoc(
	id: string,
	payload: VaultDocSaveInput,
	fetcher: typeof fetch = fetch
): Promise<VaultDocumentDetail> {
	const response = await fetcher(`/api/vault/docs/${encodeURIComponent(id)}`, {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload)
	});
	if (!response.ok) throw await parseError(response, 'Could not save Markdown file.');
	const data = (await response.json()) as { document: VaultDocumentDetail };
	return data.document;
}

export async function saveVaultConflictCopy(
	id: string,
	content: string,
	fetcher: typeof fetch = fetch
): Promise<VaultDocumentDetail> {
	const response = await fetcher(`/api/vault/docs/${encodeURIComponent(id)}/copy`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ content })
	});
	if (!response.ok) throw await parseError(response, 'Could not save conflict copy.');
	const data = (await response.json()) as { document: VaultDocumentDetail };
	return data.document;
}

export async function toggleVaultDocLock(
	id: string,
	isLocked: boolean,
	fetcher: typeof fetch = fetch
): Promise<VaultDocumentSummary> {
	const response = await fetcher(`/api/vault/docs/${encodeURIComponent(id)}/lock`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ isLocked })
	});
	if (!response.ok) throw await parseError(response, 'Could not update file lock.');
	const data = (await response.json()) as { document: VaultDocumentSummary };
	return data.document;
}

export function subscribeVaultEvents(onEvent: (event: VaultSseEvent) => void): () => void {
	if (typeof EventSource === 'undefined') return () => {};
	const source = new EventSource('/api/vault/events');
	const listener = (message: MessageEvent<string>) => {
		try {
			const parsed = JSON.parse(message.data) as VaultSseEvent;
			onEvent(parsed);
		} catch {
			// Ignore malformed keepalive frames.
		}
	};
	source.addEventListener('vault', listener as EventListener);
	return () => {
		source.removeEventListener('vault', listener as EventListener);
		source.close();
	};
}
