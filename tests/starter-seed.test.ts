import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ApplicationContainer } from '../src/lib/server/config/container';
import { DatabaseClient } from '../src/lib/server/db/client';

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), prefix));
	tempDirs.push(dir);
	return dir;
}

afterEach(async () => {
	while (tempDirs.length) {
		const dir = tempDirs.pop();
		if (dir) await rm(dir, { recursive: true, force: true });
	}
});

describe('Phase 8: Default English Starter Seed & Personal Russian Seed', () => {
	it('seeds full-feature default English workspace idempotently and never resurrects after user deletes it', async () => {
		const workDir = await makeTempDir('ln-p8-en-');
		const dbPath = join(workDir, 'app.db');
		const vaultDir = join(workDir, 'starter-vault');

		const container1 = new ApplicationContainer(new DatabaseClient(dbPath));
		await container1.initialize({ watchVault: false, seedDefaultEnglish: true, defaultVaultPath: vaultDir });

		try {
			const langs = await container1.languageService.listWithStats({ includeArchived: true });
			expect(langs.length).toBe(1);
			expect(langs[0]?.slug).toBe('english');

			// 5 stage lessons + 2 universal starter lessons (Alphabet & Pronunciation, Slang & Insults) = 7
			const board = await container1.grammarKanbanService.getBoard('english');
			expect(board.cards.length).toBe(7);
			expect(new Set(board.cards.map((c) => c.kanbanStatus)).size).toBe(5);
			expect(board.overdueCount).toBe(1);
			expect(board.cards.some((c) => c.tags.includes('alphabet'))).toBe(true);
			expect(board.cards.some((c) => c.tags.includes('insults'))).toBe(true);

			// Notes & Writing across Reading, Note, Essay, Thought
			const notes = await container1.vaultService.listDocuments({
				languageSlug: 'english',
				docTypes: ['reading', 'note', 'essay', 'thought']
			});
			expect(notes.length).toBe(4);

			// 6 Vocabulary words + 4 Idioms + 10 FSRS Flashcards
			const vocab = await container1.vocabularyService.listForLanguage('english');
			expect(vocab.classifications.length).toBe(4);
			expect(vocab.items.filter((i) => i.itemType === 'word').length).toBe(6);
			expect(vocab.items.filter((i) => i.itemType === 'idiom').length).toBe(4);

			const deck = await container1.fsrsService.getDeck({ languageSlug: 'english', dueOnly: true });
			expect(deck.summary.totalCount).toBe(10);

			// Calendar, Tasks, Resources (all 3 columns), Sticky Notes
			const cal = await container1.calendarService.getOverview('english');
			expect(cal.tasks.length).toBe(3);
			expect(cal.schedules.length).toBe(1);
			expect(cal.events.length).toBe(1);

			const res = await container1.resourceService.listResources('english');
			expect(new Set(res.map((r) => r.category)).size).toBe(3);

			const stickies = await container1.resourceService.listStickyNotes('english');
			expect(stickies.length).toBe(2);

			// Re-running seed must be a no-op
			const secondRun = await container1.starterSeedService.seedDefaultEnglishIfEmpty({
				defaultVaultPath: vaultDir,
				watch: false
			});
			expect(secondRun.seeded).toBe(false);

			// Delete English and reboot -> must NOT resurrect English
			await container1.languageService.delete('english');
		} finally {
			await container1.dispose();
		}

		const container2 = new ApplicationContainer(new DatabaseClient(dbPath));
		await container2.initialize({ watchVault: false, seedDefaultEnglish: true, defaultVaultPath: vaultDir });
		try {
			expect((await container2.languageService.list({ includeArchived: true })).length).toBe(0);
		} finally {
			await container2.dispose();
		}
	});

	it('seeds Müslüm personal Russian workspace from PNG references idempotently alongside English', async () => {
		const workDir = await makeTempDir('ln-p8-ru-');
		const dbPath = join(workDir, 'app.db');
		const vaultDir = join(workDir, 'starter-vault');

		const container = new ApplicationContainer(new DatabaseClient(dbPath));
		await container.initialize({ watchVault: false, seedDefaultEnglish: true, defaultVaultPath: vaultDir });

		try {
			const seededRu = await container.starterSeedService.seedPersonalRussian({
				defaultVaultPath: vaultDir,
				watch: false
			});
			expect(seededRu.seeded).toBe(true);

			const langs = await container.languageService.list({ includeArchived: true });
			expect(langs.map((l) => l.slug).sort()).toEqual(['english', 'russian']);

			const board = await container.grammarKanbanService.getBoard('russian');
			expect(board.cards.length).toBe(10);
			expect(board.cards.find((c) => c.title === 'ظبط الأبجدية الروسية')?.kanbanStatus).toBe('in_progress');
			expect(board.cards.filter((c) => c.kanbanStatus === 'not_started').length).toBe(9);
			expect(board.cards.some((c) => c.tags.includes('insults'))).toBe(true);

			// Creating any new language automatically provisions Alphabet & Pronunciation + Slang & Insults
			await container.languageService.create({
				slug: 'turkish',
				name: 'Turkish',
				nativeName: 'Türkçe',
				flagCode: 'TR',
				coverImageUrl: 'preset:sage',
				cefrLevel: 'A1',
				dictionaryUrl: null,
				speechLang: 'tr-TR',
				vocabSchemaJson: '[]'
			});
			const trBoard = await container.grammarKanbanService.getBoard('turkish');
			expect(trBoard.cards.map((c) => c.title).sort()).toEqual(['Alphabet and Pronunciation', 'Slang and Insults']);

			const resources = await container.resourceService.listResources('russian');
			expect(resources.some((r) => r.title.includes('محمود عبد الوهاب'))).toBe(true);
			expect(resources.some((r) => r.title.includes('Tim Seeger'))).toBe(true);

			const vocab = await container.vocabularyService.listForLanguage('russian');
			expect(vocab.items.filter((i) => i.itemType === 'word').length).toBe(6);
			expect(vocab.items.filter((i) => i.itemType === 'idiom').length).toBe(4);
			expect(vocab.items.find((i) => i.term === 'молоко')?.metadata.gender).toBe('neuter');

			const stickies = await container.resourceService.listStickyNotes('russian');
			expect(stickies[0]?.body).toContain('1/10/2024');

			// Idempotent second call
			const repeat = await container.starterSeedService.seedPersonalRussian({
				defaultVaultPath: vaultDir,
				watch: false
			});
			expect(repeat.seeded).toBe(false);
		} finally {
			await container.dispose();
		}
	});
});
