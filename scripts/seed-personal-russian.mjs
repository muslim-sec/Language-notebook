import { createServer } from 'vite';

const server = await createServer({
	server: { middlewareMode: true },
	appType: 'custom'
});

try {
	const { ApplicationContainer } = await server.ssrLoadModule('/src/lib/server/config/container.ts');
	const container = new ApplicationContainer();
	await container.initialize({ watchVault: false, seedDefaultEnglish: true });
	const russianResult = await container.starterSeedService.seedPersonalRussian({ watch: false });
	await container.starterSeedService.ensureStarterLessonsForAllLanguages();
	const allLanguages = await container.languageService.listWithStats({ includeArchived: true });
	console.log('Personal Russian seed complete:', russianResult);
	for (const lang of allLanguages) {
		console.log(
			`- ${lang.name} (${lang.slug}, ${lang.cefrLevel}): ${lang.grammarCount} grammar, ${lang.noteCount} notes, ${lang.vocabCount} vocab/idioms, ${lang.dueCount} due flashcards`
		);
	}
	await container.dispose();
} finally {
	await server.close();
}
process.exit(0);
