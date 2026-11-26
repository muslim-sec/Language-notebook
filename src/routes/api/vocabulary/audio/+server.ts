import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { AudioUploadError } from '$lib/server/services/VocabularyService';
import { VaultNotAccessibleError, VaultPathTraversalError } from '$lib/server/storage/VaultPathGuard';

export async function POST({ request }: { request: Request }) {
	try {
		const formData = await request.formData();
		const languageSlug = String(formData.get('languageSlug') ?? '').trim().toLowerCase();
		const file = formData.get('audio');
		if (!languageSlug || !(file instanceof File)) {
			return json({ code: 'INVALID_AUDIO_UPLOAD', message: 'Missing languageSlug or audio file.' }, { status: 400 });
		}
		const bytes = new Uint8Array(await file.arrayBuffer());
		const { vocabularyService } = await getContainer();
		const audioPath = await vocabularyService.saveAudioAttachment(languageSlug, file.name, bytes);
		return json({ audioPath }, { status: 201 });
	} catch (error) {
		if (error instanceof AudioUploadError) {
			return json({ code: 'INVALID_AUDIO', message: error.message }, { status: 400 });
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
