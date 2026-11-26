import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { VaultNotAccessibleError, VaultPathTraversalError } from '$lib/server/storage/VaultPathGuard';
import { vaultDocCreateSchema, vaultDocTypeSchema } from '$lib/shared/schemas';
import type { VaultDocType } from '$lib/shared/contracts';

export async function GET({ url }: { url: URL }) {
	const languageSlug = url.searchParams.get('language') ?? undefined;
	const docTypesParam = url.searchParams.get('docTypes');
	let docTypes: VaultDocType[] | undefined;

	if (docTypesParam) {
		docTypes = docTypesParam
			.split(',')
			.map((value) => vaultDocTypeSchema.safeParse(value.trim()))
			.filter((result) => result.success)
			.map((result) => result.data);
	}

	const { vaultService } = await getContainer();
	const documents = await vaultService.listDocuments({ languageSlug, docTypes });
	return json({ documents });
}

export async function POST({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = vaultDocCreateSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_DOCUMENT', message: 'Please check the document details.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	try {
		const { vaultService } = await getContainer();
		const document = await vaultService.createDocument(parsed.data);
		return json({ document }, { status: 201 });
	} catch (error) {
		if (error instanceof VaultPathTraversalError) {
			return json({ code: 'PATH_FORBIDDEN', message: error.message }, { status: 403 });
		}
		if (error instanceof VaultNotAccessibleError) {
			return json({ code: 'VAULT_UNAVAILABLE', message: error.message }, { status: 409 });
		}
		throw error;
	}
}
