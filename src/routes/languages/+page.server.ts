import type { PageServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: PageServerLoad = async () => {
	const { languageService, vaultService } = await getContainer();
	const [languages, vaultStatus] = await Promise.all([
		languageService.listWithStats({ includeArchived: true }),
		vaultService.getStatus()
	]);
	return { languages, vaultStatus };
};
