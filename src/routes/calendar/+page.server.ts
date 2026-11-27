import type { PageServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: PageServerLoad = async () => {
	const { languageService, calendarService, vaultService } = await getContainer();
	const [languages, calendar, vaultStatus] = await Promise.all([
		languageService.listWithStats({ includeArchived: false }),
		calendarService.getOverview(),
		vaultService.getStatus()
	]);
	return { languages, calendar, vaultStatus };
};
