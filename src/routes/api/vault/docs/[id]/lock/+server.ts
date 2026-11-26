import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { VaultDocumentNotFoundError } from '$lib/server/services/VaultService';
import { vaultDocLockSchema } from '$lib/shared/schemas';

export async function PATCH({ params, request }: { params: { id: string }; request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vaultDocLockSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json({ code: 'INVALID_LOCK_PAYLOAD', message: 'Expected boolean isLocked.' }, { status: 400 });
	}
	try {
		const { vaultService } = await getContainer();
		const document = await vaultService.toggleLock(params.id, parsed.data.isLocked);
		return json({ document });
	} catch (error) {
		if (error instanceof VaultDocumentNotFoundError) {
			return json({ code: 'DOCUMENT_NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
