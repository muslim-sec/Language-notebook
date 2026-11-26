import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import { LanguageAlreadyExistsError, LanguageService } from '$lib/server/services/LanguageService';
import { languageInputSchema } from '$lib/shared/schemas';

function service() {
	return getContainer().then(({ database }) => new LanguageService(new LanguageRepository(database)));
}

export async function GET() {
	return json({ languages: (await service()).list() });
}

export async function POST({ request }: { request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = languageInputSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json({ code: 'INVALID_LANGUAGE', message: 'Please correct the language fields.', issues: parsed.error.issues }, { status: 400 });
	}
	try {
		return json({ language: (await service()).create(parsed.data) }, { status: 201 });
	} catch (error) {
		if (error instanceof LanguageAlreadyExistsError) {
			return json({ code: 'LANGUAGE_EXISTS', message: error.message }, { status: 409 });
		}
		throw error;
	}
}
