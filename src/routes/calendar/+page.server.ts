import type { PageServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: PageServerLoad = async () => {
	const { languageService } = await getContainer();
	return {
		languages: await languageService.listWithStats({ includeArchived: false })
	};
};
