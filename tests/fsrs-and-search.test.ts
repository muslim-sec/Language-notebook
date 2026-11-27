import { mkdtemp, mkdir, rm } from 'node:fs/promises';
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

describe('Milestone 4: FSRS Spaced Repetition & Cyrillic/Arabic FTS5 Global Search', () => {
	it('schedules FSRS reviews via ts-fsrs, appends immutable review_logs, supports filters and suspend', async () => {
		const workDir = await makeTempDir('ln-m4-fsrs-');
		const container = new ApplicationContainer(new DatabaseClient(join(workDir, 'app.db')));
		await container.initialize({ watchVault: false });

		try {
			await container.languageService.create({
				slug: 'russian',
				name: 'Russian',
				nativeName: 'Русский',
				flagCode: 'RU',
				coverImageUrl: 'preset:rose',
				cefrLevel: 'A1',
				dictionaryUrl: null,
				speechLang: 'ru-RU',
				vocabSchemaJson: '[]'
			});

			await container.vocabularyService.createItem({
				languageSlug: 'russian',
				itemType: 'word',
				term: 'молоко',
				meaning: 'milk',
				phonetic: 'malakó',
				cefrLevel: 'A1',
				metadata: { gender: 'neuter' },
				tags: ['food'],
				isFavorite: false,
				createFlashcard: true
			});

			await container.vocabularyService.createItem({
				languageSlug: 'russian',
				itemType: 'idiom',
				term: 'ни пуха ни пера',
				meaning: 'break a leg',
				cefrLevel: 'B1',
				metadata: {},
				tags: ['idiom'],
				isFavorite: false,
				createFlashcard: true
			});

			const t0 = Date.now() + 1000;
			const deck0 = await container.fsrsService.getDeck({ languageSlug: 'russian', dueOnly: true }, t0);
			expect(deck0.cards.length).toBe(2);
			expect(deck0.summary.dueCount).toBe(2);
			expect(deck0.summary.newCount).toBe(2);
			expect(deck0.cards[0]?.intervalPreviews.good).toBeTruthy();
			expect(deck0.cards[0]?.intervalPreviews.easy).toBeTruthy();

			// Filter by level & itemType
			const idiomDeck = await container.fsrsService.getDeck(
				{ languageSlug: 'russian', level: 'B1', itemType: 'idiom', dueOnly: true },
				t0
			);
			expect(idiomDeck.cards.length).toBe(1);
			expect(idiomDeck.cards[0]?.term).toBe('ни пуха ни пера');

			// Rate first card 'easy' -> moves to Review state with positive stability and future dueAt
			const cardId = deck0.cards[0]!.id;
			const rev1 = await container.fsrsService.submitReview(cardId, 'easy', t0);
			expect(rev1.card.reps).toBe(1);
			expect(rev1.card.stability).toBeGreaterThan(0);
			expect(rev1.nextDueAt).toBeGreaterThan(t0);
			expect(rev1.card.state).toBe(2); // State.Review

			// Rate again 5 days later with 'again' -> triggers relearning & increments lapses, appending 2nd immutable log
			const t1 = t0 + 5 * 86_400_000;
			const rev2 = await container.fsrsService.submitReview(cardId, 'again', t1);
			expect(rev2.card.reps).toBe(2);
			expect(rev2.card.lapses).toBe(1);
			expect(rev2.card.state).toBe(3); // State.Relearning

			const logs = await container.flashcardRepository.listReviewLogs(cardId);
			expect(logs.length).toBe(2);
			expect(logs[0]?.id).toBe(rev1.reviewLogId);
			expect(logs[1]?.id).toBe(rev2.reviewLogId);

			// Suspend the second card -> excluded from default queue
			const secondCardId = deck0.cards[1]!.id;
			await container.fsrsService.toggleSuspended(secondCardId, true, t1);
			const afterSuspend = await container.fsrsService.getDeck({ languageSlug: 'russian', dueOnly: false }, t1);
			expect(afterSuspend.cards.some((c) => c.id === secondCardId)).toBe(false);
		} finally {
			await container.dispose();
		}
	});

	it('searches Cyrillic and Arabic text across SQLite vault_fts and vocabulary_items without FTS syntax crashes', async () => {
		const workDir = await makeTempDir('ln-m4-search-');
		const vaultDir = join(workDir, 'ObsidianVault');
		await mkdir(vaultDir, { recursive: true });
		const container = new ApplicationContainer(new DatabaseClient(join(workDir, 'app.db')));
		await container.initialize({ watchVault: false });

		try {
			await container.vaultService.configureVaultPath(vaultDir, { watch: false });
			await container.languageService.create({
				slug: 'russian',
				name: 'Russian',
				nativeName: 'Русский',
				flagCode: 'RU',
				coverImageUrl: 'preset:rose',
				cefrLevel: 'A1',
				dictionaryUrl: null,
				speechLang: 'ru-RU',
				vocabSchemaJson: '[]'
			});

			const grammarDoc = await container.vaultService.createDocument({
				languageSlug: 'russian',
				docType: 'grammar',
				title: 'الدرس الأول — الحالات الإعرابية',
				level: 'A1',
				body: 'في قواعد اللغة الروسية نستخدم كلمة молоко في حالة المفعول به: Я пью молоко.'
			});

			await container.vocabularyService.createItem({
				languageSlug: 'russian',
				itemType: 'word',
				term: 'молоко',
				meaning: 'الحليب / milk',
				cefrLevel: 'A1',
				metadata: {},
				tags: ['food'],
				isFavorite: false,
				createFlashcard: true
			});

			// Cyrillic FTS5 + Vocabulary search
			const cyrillicHits = await container.searchService.search({ q: 'молоко', scope: 'all', limit: 20 });
			expect(cyrillicHits.some((h) => h.kind === 'document' && h.id === grammarDoc.id)).toBe(true);
			expect(cyrillicHits.some((h) => h.kind === 'vocabulary' && h.title === 'молоко')).toBe(true);
			expect(cyrillicHits.find((h) => h.kind === 'document')?.href).toContain(`?doc=${grammarDoc.id}`);

			// Arabic RTL FTS5 search
			const arabicDocHits = await container.searchService.search({ q: 'قواعد', scope: 'docs', limit: 10 });
			expect(arabicDocHits.length).toBe(1);
			expect(arabicDocHits[0]?.id).toBe(grammarDoc.id);

			// Arabic meaning search in vocabulary
			const arabicVocabHits = await container.searchService.search({ q: 'الحليب', scope: 'vocab', limit: 10 });
			expect(arabicVocabHits.length).toBe(1);
			expect(arabicVocabHits[0]?.title).toBe('молоко');

			// Malformed / adversarial FTS5 punctuation query must never crash
			const safeHits = await container.searchService.search({
				q: '"молоко" OR (1=1) * ? : ---',
				scope: 'all',
				limit: 10
			});
			expect(Array.isArray(safeHits)).toBe(true);
		} finally {
			await container.dispose();
		}
	});
});
