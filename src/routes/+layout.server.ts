import type { LayoutServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: LayoutServerLoad = async ({ locals }) => {
	const { settingsService } = await getContainer();
	const [settings, languageOverrides] = await Promise.all([
		settingsService.getGlobalSettings(),
		settingsService.listLanguageDisplayOverridesBySlug()
	]);

	return {
		settings,
		languageOverrides,
		isRemoteReadOnly: locals.isRemoteReadOnly
	};
};
