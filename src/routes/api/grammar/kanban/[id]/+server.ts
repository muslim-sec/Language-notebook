import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { VaultDocumentLockedError, VaultDocumentNotFoundError } from '$lib/server/services/VaultService';
import { VaultConflictError } from '$lib/server/storage/ConflictGuard';
import { MalformedFrontmatterError } from '$lib/server/storage/FrontmatterPatcher';
import { grammarKanbanMoveSchema } from '$lib/shared/schemas';

export async function PATCH({ params, request }: { params: { id: string }; request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = grammarKanbanMoveSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_KANBAN_MOVE', message: 'Invalid grammar Kanban update.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	try {
		const { grammarKanbanService } = await getContainer();
		const result = await grammarKanbanService.moveLesson(params.id, parsed.data);
		return json(result);
	} catch (error) {
		if (error instanceof VaultDocumentNotFoundError) {
			return json({ code: 'DOCUMENT_NOT_FOUND', message: error.message }, { status: 404 });
		}
		if (error instanceof VaultDocumentLockedError) {
			return json({ code: 'DOCUMENT_LOCKED', message: error.message }, { status: 423 });
		}
		if (error instanceof MalformedFrontmatterError) {
			return json({ code: 'MALFORMED_FRONTMATTER', message: error.message }, { status: 422 });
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
		throw error;
	}
}
