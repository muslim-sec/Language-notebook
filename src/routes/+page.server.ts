import type { PageServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: PageServerLoad = async ({ url }) => {
	const includeArchived = url.searchParams.get('archived') === 'true';
	const { languageService, vaultService } = await getContainer();
	const [languages, vaultStatus] = await Promise.all([
		languageService.listWithStats({ includeArchived }),
		vaultService.getStatus()
	]);
	return {
		languages,
		vaultStatus,
		includeArchived
	};
};
