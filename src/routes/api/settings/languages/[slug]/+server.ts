import { json } from '@sveltejs/kit';
import { getContainer } from '$lib/server/config/container';
import { LanguageNotFoundError, UnsupportedLanguageTypographyError } from '$lib/server/services/SettingsService';
import { languageTypographyOverridePatchSchema } from '$lib/shared/schemas';

export async function GET({ params }: { params: { slug: string } }) {
	try {
		const { settingsService } = await getContainer();
		const override = await settingsService.getLanguageDisplayOverride(params.slug);
		return json({ override });
	} catch (error) {
		if (error instanceof LanguageNotFoundError) {
			return json({ code: 'LANGUAGE_NOT_FOUND', message: error.message }, { status: 404 });
		}
		throw error;
	}
}

export async function PATCH({ params, request }: { params: { slug: string }; request: Request }) {
	if (!request.headers.get('content-type')?.includes('application/json')) {
		return json({ code: 'INVALID_CONTENT_TYPE', message: 'Expected application/json.' }, { status: 415 });
	}
	const parsed = languageTypographyOverridePatchSchema.safeParse(await request.json());
	if (!parsed.success) {
		return json(
			{
				code: 'INVALID_LANGUAGE_TYPOGRAPHY',
				message: 'Please correct the language typography fields.',
				issues: parsed.error.issues
			},
			{ status: 400 }
		);
	}
	try {
		const { settingsService } = await getContainer();
		const override = await settingsService.updateLanguageDisplayOverride(params.slug, parsed.data);
		return json({ override });
	} catch (error) {
		if (error instanceof LanguageNotFoundError) {
			return json({ code: 'LANGUAGE_NOT_FOUND', message: error.message }, { status: 404 });
		}
		if (error instanceof UnsupportedLanguageTypographyError) {
			return json({ code: 'INVALID_LANGUAGE_TYPOGRAPHY', message: error.message }, { status: 400 });
		}
		throw error;
	}
}
