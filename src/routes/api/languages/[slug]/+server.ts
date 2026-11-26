import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { LanguageDoesNotExistError } from '$lib/server/services/LanguageService';
import { languageUpdateSchema } from '$lib/shared/schemas';

export async function GET({ params }: { params: { slug: string } }) {
	const { languageService } = await getContainer();
	const language = await languageService.findBySlug(params.slug);
	if (!language) {
		return json({ code: 'LANGUAGE_NOT_FOUND', message: `Language "${params.slug}" was not found.` }, { status: 404 });
	}
	return json({ language });
}

export async function PATCH({ params, request }: { params: { slug: string }; request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = languageUpdateSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_LANGUAGE', message: 'Please correct the language fields.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	try {
		const { languageService } = await getContainer();
		const language = await languageService.update(params.slug, parsed.data);
		return json({ language });
	} catch (error) {
		if (error instanceof LanguageDoesNotExistError) {
			return json({ code: 'LANGUAGE_NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}

export async function DELETE({ params }: { params: { slug: string } }) {
	try {
		const { languageService } = await getContainer();
		await languageService.delete(params.slug);
		return json({ deleted: true });
	} catch (error) {
		if (error instanceof LanguageDoesNotExistError) {
			return json({ code: 'LANGUAGE_NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}
