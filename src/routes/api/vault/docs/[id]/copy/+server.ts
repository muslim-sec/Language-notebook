import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { VaultDocumentNotFoundError } from '$lib/server/services/VaultService';
import { vaultDocCopySchema } from '$lib/shared/schemas';

export async function POST({ params, request }: { params: { id: string }; request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vaultDocCopySchema.safeParse(await request.json());
	if (!parsed.success) {
		return json({ code: 'INVALID_COPY_PAYLOAD', message: 'Invalid Markdown draft copy.' }, { status: 400 });
	}
	try {
		const { vaultService } = await getContainer();
		const document = await vaultService.saveConflictCopy(params.id, parsed.data.content);
		return json({ document }, { status: 201 });
	} catch (error) {
		if (error instanceof VaultDocumentNotFoundError) {
			return json({ code: 'DOCUMENT_NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
