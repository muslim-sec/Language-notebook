import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { ApplicationContainer } from '../src/lib/server/config/container';
import { DatabaseClient } from '../src/lib/server/db/client';
import { flashcards } from '../src/lib/server/db/schema';
import { extractSentenceContext } from '../src/lib/shared/textContext';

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

describe('Milestone 3: BiDi Sentence Context, Vocabulary/Idioms, Audio & Conflict-Aware Import/Export', () => {
	it('extracts accurate sentence boundaries across Arabic RTL, Russian Cyrillic, English, CJK, and long paragraphs', () => {
		// Arabic RTL with Arabic question mark (؟)
		const arabicPara = 'مرحباً يا صديقي! هل تشرب القهوة صباحاً؟ أنا أفضل الشاي الأخضر.';
		const arabicWord = 'القهوة';
		expect(extractSentenceContext(arabicPara, arabicWord, arabicPara.indexOf(arabicWord))).toBe(
			'هل تشرب القهوة صباحاً؟'
		);

		// Russian Cyrillic with combining acute accent
		const ruPara = 'Сегодня холодно. Я пью горячее молокó утром! Потом иду работать.';
		const ruWord = 'молокó';
		expect(extractSentenceContext(ruPara, ruWord, ruPara.indexOf(ruWord))).toBe('Я пью горячее молокó утром!');

		// Mixed Arabic + Russian bilingual line
		const mixed = 'ملاحظة مهمة: كلمة Привет تعني مرحباً. وتستخدم بين الأصدقاء.';
		expect(extractSentenceContext(mixed, 'Привет', mixed.indexOf('Привет'))).toBe(
			'ملاحظة مهمة: كلمة Привет تعني مرحباً.'
		);

		// CJK sentence delimiter (。)
		const cjk = '今天天气很好。我去图书馆学习中文。晚上看电影。';
		expect(extractSentenceContext(cjk, '图书馆', cjk.indexOf('图书馆'))).toBe('我去图书馆学习中文。');

		// Long unpunctuated paragraph -> clamped gracefully around selection
		const longPara = `${'word '.repeat(50)}targetTerm ${'tail '.repeat(50)}`;
		const excerpt = extractSentenceContext(longPara, 'targetTerm', longPara.indexOf('targetTerm'));
		expect(excerpt).toContain('targetTerm');
		expect(excerpt.length).toBeLessThanOrEqual(262);
	});

	it('supports Vocabulary & Idiom CRUD, classifications, per-language metadata, Quick-Add provenance, and safe audio clips', async () => {
		const workDir = await makeTempDir('ln-m3-');
		const vaultDir = join(workDir, 'ObsidianVault');
		await mkdir(vaultDir, { recursive: true });
		const dbClient = new DatabaseClient(join(workDir, 'app.db'));
		const container = new ApplicationContainer(dbClient);
		await container.initialize({ watchVault: false });

		try {
			await container.vaultService.configureVaultPath(vaultDir, { watch: false });
			const russian = await container.languageService.create({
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

			const readingDoc = await container.vaultService.createDocument({
				languageSlug: 'russian',
				docType: 'reading',
				title: 'Morning Story',
				body: 'Сегодня утром я купил свежее молоко.'
			});

			const foodClass = await container.vocabularyService.createClassification({
				languageSlug: 'russian',
				name: 'Food & Drink',
				colorToken: 'rose'
			});

			// Quick-Add word with Russian metadata + reading source provenance + auto flashcard
			const word = await container.vocabularyService.createItem({
				languageSlug: 'russian',
				itemType: 'word',
				term: 'молоко',
				meaning: 'milk',
				phonetic: 'malakó',
				exampleSentence: 'Сегодня утром я купил свежее молоко.',
				cefrLevel: 'A1',
				classificationId: foodClass.id,
				sourceDocumentId: readingDoc.id,
				sourceExcerpt: 'Сегодня утром я купил свежее молоко.',
				metadata: { stress: 'молокó', gender: 'neuter' },
				tags: ['food', 'daily'],
				isFavorite: false,
				createFlashcard: true
			});

			expect(word.itemType).toBe('word');
			expect(word.metadata.stress).toBe('молокó');
			expect(word.metadata.gender).toBe('neuter');
			expect(word.sourceDocumentId).toBe(readingDoc.id);

			// Verify default FSRS flashcard row was created
			const cards = await dbClient.orm.select().from(flashcards).where(eq(flashcards.vocabularyId, word.id));
			expect(cards.length).toBe(1);
			expect(cards[0]?.languageId).toBe(russian.id);

			// Create an Idiom entry
			const idiom = await container.vocabularyService.createItem({
				languageSlug: 'russian',
				itemType: 'idiom',
				term: 'ни пуха ни пера',
				meaning: 'good luck (break a leg)',
				cefrLevel: 'B1',
				metadata: {},
				tags: ['idiom'],
				isFavorite: false,
				createFlashcard: false
			});
			expect(idiom.itemType).toBe('idiom');

			const wordsOnly = await container.vocabularyService.listForLanguage('russian', { itemType: 'word' });
			const idiomsOnly = await container.vocabularyService.listForLanguage('russian', { itemType: 'idiom' });
			expect(wordsOnly.items.length).toBe(1);
			expect(idiomsOnly.items.length).toBe(1);

			// Upload valid local audio clip into <Vault>/Russian/_attachments/audio/
			const uploadedRelPath = await container.vocabularyService.saveAudioAttachment(
				'russian',
				'moloko.mp3',
				Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00])
			);
			expect(uploadedRelPath).toMatch(/^Russian\/_attachments\/audio\/.*\.mp3$/);

			// Reject disallowed extension (.svg)
			await expect(
				container.vocabularyService.saveAudioAttachment('russian', 'evil.svg', Buffer.from('<svg></svg>'))
			).rejects.toThrow(/Unsupported audio format/i);

			// Attach audio to vocab item and verify it serves via vaultService.readAsset
			const updated = await container.vocabularyService.updateItem(word.id, { audioPath: uploadedRelPath });
			expect(updated.audioPath).toBe(uploadedRelPath);
			const asset = await container.vaultService.readAsset(uploadedRelPath);
			expect(asset.mimeType).toBe('audio/mpeg');
		} finally {
			await container.dispose();
		}
	});

	it('exports CSV/Markdown with stable IDs and detects & resolves merge conflicts during 2-step import', async () => {
		const workDir = await makeTempDir('ln-m3-exchange-');
		const container = new ApplicationContainer(new DatabaseClient(join(workDir, 'app.db')));
		await container.initialize({ watchVault: false });

		try {
			await container.languageService.create({
				slug: 'chinese',
				name: 'Chinese',
				nativeName: '中文',
				flagCode: 'CN',
				coverImageUrl: 'preset:sage',
				cefrLevel: 'A1',
				dictionaryUrl: null,
				speechLang: 'zh-CN',
				vocabSchemaJson: '[]'
			});

			const itemA = await container.vocabularyService.createItem({
				languageSlug: 'chinese',
				itemType: 'word',
				term: '咖啡',
				meaning: 'coffee',
				phonetic: 'kāfēi',
				metadata: { pinyin: 'kāfēi', tone: '1-1' },
				tags: ['drink'],
				isFavorite: false,
				createFlashcard: true
			});
			const itemB = await container.vocabularyService.createItem({
				languageSlug: 'chinese',
				itemType: 'word',
				term: '茶',
				meaning: 'tea',
				phonetic: 'chá',
				metadata: { pinyin: 'chá', tone: '2' },
				tags: [],
				isFavorite: false,
				createFlashcard: true
			});

			// Export Markdown & CSV
			const mdExport = await container.vocabularyService.exportForLanguage('chinese', 'md');
			expect(mdExport.body).toContain(`<!-- id:${itemA.id} -->`);
			expect(mdExport.body).toContain('咖啡');

			const csvExport = await container.vocabularyService.exportForLanguage('chinese', 'csv');
			expect(csvExport.body).toContain(itemA.id);
			expect(csvExport.body).toContain('kāfēi');

			// Build an edited Markdown import based on the real exported table format:
			// 0. itemA with changed meaning -> conflict_id (resolve: use_imported)
			// 1. itemB unchanged -> unchanged
			// 2. duplicate term without ID -> duplicate_term (resolve: import_as_copy)
			// 3. brand new word -> new
			const editedMd = [
				'| Term | Meaning | Type | Phonetic | Example | Translation | Level | Classification | Tags | Metadata |',
				'| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
				`| 咖啡 <!-- id:${itemA.id} --> | black coffee | word | kāfēi | | | A1 | | drink | {"pinyin":"kāfēi","tone":"1-1"} |`,
				`| 茶 <!-- id:${itemB.id} --> | tea | word | chá | | | A1 | | | {"pinyin":"chá","tone":"2"} |`,
				`| 咖啡 | iced coffee | word | kāfēi | | | A1 | | | {} |`,
				`| 水 | water | word | shuǐ | | | A1 | | drink | {"pinyin":"shuǐ","tone":"3"} |`
			].join('\n');

			const preview = await container.vocabularyService.previewImport({
				languageSlug: 'chinese',
				format: 'md',
				content: editedMd
			});
			expect(preview.map((i) => i.status)).toEqual(['conflict_id', 'unchanged', 'duplicate_term', 'new']);

			const committed = await container.vocabularyService.commitImport({
				languageSlug: 'chinese',
				format: 'md',
				content: editedMd,
				mode: 'commit',
				resolutions: {
					'0': 'use_imported',
					'2': 'import_as_copy'
				}
			});
			expect(committed.updated).toBe(1);
			expect(committed.created).toBe(2); // duplicate_term copy + new word 水
			expect(committed.skipped).toBe(1); // unchanged 茶

			const { items: allAfter } = await container.vocabularyService.listForLanguage('chinese');
			expect(allAfter.length).toBe(4);
			expect(allAfter.find((i) => i.id === itemA.id)?.meaning).toBe('black coffee');
			expect(allAfter.some((i) => i.term === '水' && i.metadata.tone === '3')).toBe(true);
		} finally {
			await container.dispose();
		}
	});
});
