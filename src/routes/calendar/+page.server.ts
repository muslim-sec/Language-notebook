import type { PageServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: PageServerLoad = async () => {
	const { languageService, calendarService } = await getContainer();
	const [languages, calendar] = await Promise.all([
		languageService.listWithStats({ includeArchived: false }),
		calendarService.getOverview()
	]);
	return { languages, calendar };
};
