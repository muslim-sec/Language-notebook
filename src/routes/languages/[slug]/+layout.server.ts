import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: LayoutServerLoad = async ({ params }) => {
	const { languageService, vaultService, settingsService } = await getContainer();
	const languages = await languageService.listWithStats({ includeArchived: true });
	const language = languages.find((item) => item.slug === params.slug);
	if (!language) {
		throw error(404, `Language "${params.slug}" was not found.`);
	}

	const [documents, vaultStatus, languageOverride] = await Promise.all([
		vaultService.listDocuments({ languageSlug: language.slug }),
		vaultService.getStatus(),
		settingsService.getLanguageDisplayOverride(language.slug)
	]);

	return {
		language,
		documents,
		vaultStatus,
		languageOverride
	};
};
