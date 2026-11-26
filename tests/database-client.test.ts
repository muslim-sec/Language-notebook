import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseClient } from '../src/lib/server/db/client';
import {
	classifications,
	flashcards,
	languages,
	resources,
	reviewLogs,
	stickyNotes,
	studyEvents,
	studySchedules,
	studySessions,
	studyTasks,
	vaultDocuments,
	vocabularyItems
} from '../src/lib/server/db/schema';

let directory: string | undefined;

afterEach(async () => {
	if (directory) await rm(directory, { recursive: true, force: true });
	directory = undefined;
});

describe('DatabaseClient & Drizzle ORM Layer', () => {
	it('applies all MVP migrations with FTS5 and supports Drizzle ORM across all MVP tables', async () => {
		directory = await mkdtemp(join(tmpdir(), 'language-notebook-'));
		const database = new DatabaseClient(join(directory, 'notebook.db'));
		await database.initialize();

		const tables = database.connection
			.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
			.all() as { name: string }[];
		const names = new Set(tables.map((row) => row.name));

		for (const required of [
			'languages',
			'app_settings',
			'language_display_settings',
			'classifications',
			'vault_documents',
			'vocabulary_items',
			'flashcards',
			'review_logs',
			'study_schedules',
			'study_events',
			'study_tasks',
			'study_sessions',
			'resources',
			'sticky_notes',
			'vault_fts'
		]) {
			expect(names.has(required), `Expected table ${required} to exist`).toBe(true);
		}

		const now = Date.now();
		await database.orm.insert(languages).values({
			id: 'lang-ru',
			slug: 'russian',
			name: 'Russian',
			nativeName: 'Русский',
			flagCode: 'RU',
			cefrLevel: 'A1',
			speechLang: 'ru-RU',
			createdAt: now,
			updatedAt: now
		});

		await database.orm.insert(classifications).values({
			id: 'cls-food',
			languageId: 'lang-ru',
			name: 'Food',
			colorToken: 'sage',
			createdAt: now,
			updatedAt: now
		});

		await database.orm.insert(vaultDocuments).values({
			id: 'doc-ru-1',
			languageId: 'lang-ru',
			relativePath: 'Russian/Grammar/A1/01-Alphabet.md',
			docType: 'grammar',
			title: 'الأبجدية الروسية',
			level: 'A1',
			kanbanStatus: 'in_progress',
			contentSha256: 'abc123',
			fileMtimeMs: now,
			indexedAt: now
		});

		// Insert both a word and an idiom into unified vocabulary_items
		await database.orm.insert(vocabularyItems).values([
			{
				id: 'vocab-1',
				languageId: 'lang-ru',
				classificationId: 'cls-food',
				itemType: 'word',
				term: 'молоко',
				meaning: 'milk',
				phonetic: 'malakó',
				sourceDocumentId: 'doc-ru-1',
				metadataJson: JSON.stringify({ stress: 'молоко́', gender: 'neuter' }),
				createdAt: now,
				updatedAt: now
			},
			{
				id: 'idiom-1',
				languageId: 'lang-ru',
				itemType: 'idiom',
				term: 'ни пуха ни пера',
				meaning: 'break a leg',
				createdAt: now,
				updatedAt: now
			}
		]);

		// Verify floating-point FSRS stability & difficulty persistence via real columns
		await database.orm.insert(flashcards).values({
			id: 'card-1',
			vocabularyId: 'vocab-1',
			languageId: 'lang-ru',
			state: 2,
			dueAt: now + 86_400_000,
			stability: 3.4525,
			difficulty: 5.125,
			elapsedDays: 1,
			scheduledDays: 4,
			learningSteps: 0,
			reps: 2,
			lapses: 0
		});

		await database.orm.insert(reviewLogs).values({
			id: 'log-1',
			flashcardId: 'card-1',
			rating: 3,
			state: 2,
			dueAt: now + 86_400_000,
			stability: 3.4525,
			difficulty: 5.125,
			elapsedDays: 1,
			lastElapsedDays: 0,
			scheduledDays: 4,
			reviewedAt: now
		});

		await database.orm.insert(studySchedules).values({
			id: 'sched-1',
			languageId: 'lang-ru',
			title: 'Thursday Russian Grammar',
			activityType: 'grammar',
			ruleJson: JSON.stringify({ weekdays: [4] }),
			startTimeHhmm: '18:00',
			durationMinutes: 45,
			createdAt: now,
			updatedAt: now
		});

		await database.orm.insert(studyEvents).values({
			id: 'event-1',
			languageId: 'lang-ru',
			title: 'Alphabet drill',
			startsAt: now,
			durationMinutes: 30,
			createdAt: now,
			updatedAt: now
		});

		await database.orm.insert(studyTasks).values({
			id: 'task-1',
			languageId: 'lang-ru',
			linkedDocumentId: 'doc-ru-1',
			scheduleId: 'sched-1',
			title: 'Revise vowel stress',
			estimatedMinutes: 20,
			createdAt: now,
			updatedAt: now
		});

		await database.orm.insert(studySessions).values({
			id: 'session-1',
			languageId: 'lang-ru',
			taskId: 'task-1',
			scheduleId: 'sched-1',
			activityType: 'grammar',
			startedAt: now - 1_200_000,
			endedAt: now,
			durationMinutes: 20,
			notes: 'Practiced open and closed syllables',
			createdAt: now
		});

		await database.orm.insert(resources).values({
			id: 'res-1',
			languageId: 'lang-ru',
			category: 'youtube',
			title: 'Russian Beginner Course',
			url: 'https://youtube.com/@example',
			createdAt: now
		});

		await database.orm.insert(stickyNotes).values({
			id: 'sticky-1',
			languageId: 'lang-ru',
			title: 'Remember stress',
			body: 'замо́к (lock) vs за́мок (castle)',
			updatedAt: now
		});

		const loadedCard = await database.orm.select().from(flashcards).where(eq(flashcards.id, 'card-1')).get();
		expect(loadedCard?.stability).toBeCloseTo(3.4525, 4);
		expect(loadedCard?.difficulty).toBeCloseTo(5.125, 3);

		const loadedSession = await database.orm
			.select()
			.from(studySessions)
			.where(eq(studySessions.id, 'session-1'))
			.get();
		expect(loadedSession?.durationMinutes).toBe(20);

		database.connection
			.prepare('INSERT INTO vault_fts (doc_id, language_slug, title, tags, body) VALUES (?, ?, ?, ?, ?)')
			.run('doc-ru-1', 'russian', 'الأبجدية الروسية', 'alphabet', 'Русский язык и молоко');
		expect(
			database.connection.prepare("SELECT count(*) AS count FROM vault_fts WHERE vault_fts MATCH 'Русский'").get()
		).toEqual({ count: 1 });
		expect(
			database.connection.prepare("SELECT count(*) AS count FROM vault_fts WHERE vault_fts MATCH 'الأبجدية'").get()
		).toEqual({ count: 1 });

		database.close();
	});

	it('upgrades an existing 0000_foundation database safely without losing existing rows', async () => {
		directory = await mkdtemp(join(tmpdir(), 'language-notebook-upgrade-'));
		const dbPath = join(directory, 'notebook.db');

		// Seed a legacy 0000_foundation.sql database with an existing language row
		const legacy = new DatabaseSync(dbPath);
		const foundationSql = await readFile(join(process.cwd(), 'drizzle', 'migrations', '0000_foundation.sql'), 'utf8');
		legacy.exec('CREATE TABLE _migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);');
		legacy.exec(foundationSql);
		legacy.prepare("INSERT INTO _migrations (id, applied_at) VALUES ('0000_foundation.sql', ?)").run(Date.now());
		legacy
			.prepare(
				"INSERT INTO languages (id, slug, name, native_name, cefr_level, speech_lang, is_archived, created_at, updated_at) VALUES ('legacy-ru', 'russian', 'Russian', 'Русский', 'A1', 'ru-RU', 0, 1000, 1000)"
			)
			.run();
		legacy.close();

		const database = new DatabaseClient(dbPath);
		await database.initialize();

		const migrated = await database.orm.select().from(languages).where(eq(languages.slug, 'russian')).get();
		expect(migrated?.id).toBe('legacy-ru');
		expect(migrated?.nativeName).toBe('Русский');
		expect(migrated?.flagCode).toBe('');
		expect(migrated?.vocabSchemaJson).toBe('[]');

		const files = await readdir(directory);
		expect(files.some((name) => name.startsWith('notebook.db.bak-'))).toBe(true);
		database.close();
	});
});
