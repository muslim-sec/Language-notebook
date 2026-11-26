import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { LanguageAlreadyExistsError } from '$lib/server/services/LanguageService';
import { languageInputSchema } from '$lib/shared/schemas';

export async function GET({ url }: { url: URL }) {
	const includeArchived = url.searchParams.get('includeArchived') === 'true';
	const { languageService } = await getContainer();
	return json({ languages: await languageService.listWithStats({ includeArchived }) });
}

export async function POST({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = languageInputSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{ code: 'INVALID_LANGUAGE', message: 'Please correct the language fields.', issues: parsed.error.issues },
			{ status: 400 }
		);
	}
	try {
		const { languageService } = await getContainer();
		return json({ language: await languageService.create(parsed.data) }, { status: 201 });
	} catch (error) {
		if (error instanceof LanguageAlreadyExistsError) {
			return json({ code: 'LANGUAGE_EXISTS', message: error.message }, { status: 409 });
		}
		throw error;
	}
}
