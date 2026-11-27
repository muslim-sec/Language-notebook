import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getContainer } from '$lib/server/config/container';

export const load: LayoutServerLoad = async ({ params }) => {
	const {
		languageService,
		vaultService,
		settingsService,
		grammarKanbanService,
		vocabularyService,
		fsrsService,
		calendarService,
		resourceService
	} = await getContainer();
	const languages = await languageService.listWithStats({ includeArchived: true });
	const language = languages.find((item) => item.slug === params.slug);
	if (!language) {
		throw error(404, `Language "${params.slug}" was not found.`);
	}

	const [
		documents,
		grammarBoard,
		vocabBundle,
		flashcardDeck,
		calendar,
		resources,
		stickyNotes,
		vaultStatus,
		languageOverride
	] = await Promise.all([
		vaultService.listDocuments({ languageSlug: language.slug }),
		grammarKanbanService.getBoard(language.slug),
		vocabularyService.listForLanguage(language.slug),
		fsrsService.getDeck({ languageSlug: language.slug, dueOnly: true }),
		calendarService.getOverview(language.slug),
		resourceService.listResources(language.slug),
		resourceService.listStickyNotes(language.slug),
		vaultService.getStatus(),
		settingsService.getLanguageDisplayOverride(language.slug)
	]);

	return {
		language,
		documents,
		grammarBoard,
		vocabularyItems: vocabBundle.items,
		classifications: vocabBundle.classifications,
		flashcardDeck,
		calendar,
		resources,
		stickyNotes,
		vaultStatus,
		languageOverride
	};
};
