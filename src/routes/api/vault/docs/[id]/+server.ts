import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { VaultDocumentLockedError, VaultDocumentNotFoundError } from '$lib/server/services/VaultService';
import { VaultConflictError } from '$lib/server/storage/ConflictGuard';
import { VaultNotAccessibleError, VaultPathTraversalError } from '$lib/server/storage/VaultPathGuard';
import { vaultDocSaveSchema } from '$lib/shared/schemas';

export async function GET({ params }: { params: { id: string } }) {
	try {
		const { vaultService } = await getContainer();
		const document = await vaultService.getDocument(params.id);
		return json({ document });
	} catch (error) {
		if (error instanceof VaultDocumentNotFoundError) {
			return json({ code: 'DOCUMENT_NOT_FOUND', message: error.message }, { status: 404 });
		}
		if (error instanceof VaultPathTraversalError) {
			return json({ code: 'PATH_FORBIDDEN', message: error.message }, { status: 403 });
		}
		if (error instanceof VaultNotAccessibleError) {
			return json({ code: 'VAULT_UNAVAILABLE', message: error.message }, { status: 409 });
		}
		throw error;
	}
}

export async function PUT({ params, request }: { params: { id: string }; request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vaultDocSaveSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_SAVE_PAYLOAD', message: 'Invalid Markdown save payload.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	try {
		const { vaultService } = await getContainer();
		const document = await vaultService.saveDocument(params.id, parsed.data);
		return json({ document });
	} catch (error) {
		if (error instanceof VaultDocumentNotFoundError) {
			return json({ code: 'DOCUMENT_NOT_FOUND', message: error.message }, { status: 404 });
		}
		if (error instanceof VaultDocumentLockedError) {
			return json({ code: 'DOCUMENT_LOCKED', message: error.message }, { status: 423 });
		}
		if (error instanceof VaultConflictError) {
			return json(
				{
					code: 'VAULT_CONFLICT',
					message: error.message,
					diskContent: error.diskContent,
					diskSha256: error.diskSha256,
					diskMtimeMs: error.diskMtimeMs
				},
				{ status: 409 }
			);
		}
		if (error instanceof VaultPathTraversalError) {
			return json({ code: 'PATH_FORBIDDEN', message: error.message }, { status: 403 });
		}
		throw error;
	}
}
