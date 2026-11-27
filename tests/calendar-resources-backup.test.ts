import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ApplicationContainer } from '../src/lib/server/config/container';
import { DatabaseClient } from '../src/lib/server/db/client';
import { InvalidBackupPayloadError } from '../src/lib/server/services/BackupService';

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

describe('Milestone 5: Calendar/Tasks/Reminders, Resources/Sticky Notes & Atomic Brain Backup', () => {
	it('manages study tasks, due reminders with snooze, recurring schedules, events, resources, and sticky notes', async () => {
		const workDir = await makeTempDir('ln-m5-');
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

			const now = Date.now();
			const task = await container.calendarService.createTask({
				kind: 'task',
				languageSlug: 'russian',
				title: 'Review Genitive Case notes',
				estimatedMinutes: 20,
				dueAt: now - 60_000,
				remindAt: now - 60_000,
				tags: ['grammar']
			});

			// Due reminder appears
			const beforeSnooze = await container.calendarService.getOverview('russian', now);
			expect(beforeSnooze.activeReminders.length).toBe(1);

			// Snooze by 60 minutes -> disappears from activeReminders at `now`
			await container.calendarService.updateTask(task.id, { snoozeMinutes: 60 }, now);
			const afterSnooze = await container.calendarService.getOverview('russian', now);
			expect(afterSnooze.activeReminders.length).toBe(0);

			// Recurring schedule + one-off event
			const schedule = await container.calendarService.createSchedule({
				kind: 'schedule',
				languageSlug: 'russian',
				title: 'Morning FSRS',
				activityType: 'flashcards',
				frequency: 'weekly',
				daysOfWeek: [1, 3, 5],
				startTimeHhmm: '08:30',
				durationMinutes: 25,
				reminderEnabled: true
			});
			expect(schedule.rule.daysOfWeek).toEqual([1, 3, 5]);

			await container.calendarService.createEvent({
				kind: 'event',
				languageSlug: 'russian',
				title: 'Speaking practice',
				startsAt: now + 3_600_000,
				durationMinutes: 45,
				notes: 'Practice past tense'
			});

			// Resources across YouTube, Tools, Culture + Sticky Note
			await container.resourceService.createResource({
				languageSlug: 'russian',
				category: 'youtube',
				title: 'Russian with Max',
				url: 'https://www.youtube.com/@RussianWithMax',
				tags: ['listening'],
				notes: 'Comprehensible input'
			});
			const note = await container.resourceService.createStickyNote({
				languageSlug: 'russian',
				title: 'Stress reminder',
				body: 'замо́к (lock) vs за́мок (castle)',
				colorToken: 'peach',
				isPinned: true
			});

			expect((await container.resourceService.listResources('russian')).length).toBe(1);
			expect((await container.resourceService.listStickyNotes('russian'))[0]?.id).toBe(note.id);
		} finally {
			await container.dispose();
		}
	});

	it('exports JSON/Markdown brain snapshots, rejects invalid backup payloads, and restores atomically with a .bak copy', async () => {
		const workDir = await makeTempDir('ln-m5-backup-');
		const dbPath = join(workDir, 'brain.db');
		const container = new ApplicationContainer(new DatabaseClient(dbPath));
		await container.initialize({ watchVault: false });

		try {
			await container.languageService.create({
				slug: 'arabic',
				name: 'Arabic',
				nativeName: 'العربية',
				flagCode: 'SA',
				coverImageUrl: 'preset:sage',
				cefrLevel: 'B1',
				dictionaryUrl: null,
				speechLang: 'ar-SA',
				vocabSchemaJson: '[]'
			});
			await container.vocabularyService.createItem({
				languageSlug: 'arabic',
				itemType: 'word',
				term: 'كتاب',
				meaning: 'book',
				cefrLevel: 'A1',
				metadata: { root: 'ك-ت-ب' },
				tags: ['study'],
				isFavorite: false,
				createFlashcard: true
			});

			const exportedJson = await container.backupService.exportJson();
			const exportedMd = await container.backupService.exportMarkdownDigest();
			expect(exportedJson.payload.version).toBe(1);
			expect(exportedMd.body).toContain('كتاب');

			// Reject malformed payload without touching current DB
			await expect(container.backupService.restoreFromJson({ version: 99 })).rejects.toThrow(
				InvalidBackupPayloadError
			);

			// Mutate state (delete Arabic), then restore from snapshot atomically
			await container.languageService.delete('arabic');
			expect((await container.languageService.list()).length).toBe(0);

			const restored = await container.backupService.restoreFromJson(JSON.parse(exportedJson.body));
			expect(restored.restoredCounts.languages).toBe(1);
			expect(restored.restoredCounts.vocabularyItems).toBe(1);
			expect(restored.backupPath).toBeTruthy();
			expect(existsSync(restored.backupPath!)).toBe(true);

			const after = await container.vocabularyService.listForLanguage('arabic');
			expect(after.items.length).toBe(1);
			expect(after.items[0]?.term).toBe('كتاب');
		} finally {
			await container.dispose();
		}
	});
});
