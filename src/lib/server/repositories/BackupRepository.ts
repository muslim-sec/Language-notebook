import { copyFileSync, existsSync } from 'node:fs';
import type { DatabaseClient } from '$lib/server/db/client';
import {
	appSettings,
	classifications,
	flashcards,
	languageDisplaySettings,
	languages,
	resources,
	reviewLogs,
	stickyNotes,
	studyEvents,
	studySchedules,
	studySessions,
	studyTasks,
	vocabularyItems
} from '$lib/server/db/schema';
import type { BrainBackupPayload } from '$lib/shared/schemas';

/**
 * Owns full SQLite export and atomic restore ("Download My Brain").
 * All direct SQLite transaction control and `.bak` file snapshots remain isolated here.
 */
export class BackupRepository {
	constructor(private readonly database: DatabaseClient) {}

	async exportSnapshot(): Promise<BrainBackupPayload> {
		const orm = this.database.orm;
		const [
			settingsRows,
			languageRows,
			displayRows,
			classificationRows,
			vocabRows,
			flashcardRows,
			reviewLogRows,
			scheduleRows,
			eventRows,
			taskRows,
			sessionRows,
			resourceRows,
			stickyNoteRows
		] = await Promise.all([
			orm.select().from(appSettings),
			orm.select().from(languages),
			orm.select().from(languageDisplaySettings),
			orm.select().from(classifications),
			orm.select().from(vocabularyItems),
			orm.select().from(flashcards),
			orm.select().from(reviewLogs),
			orm.select().from(studySchedules),
			orm.select().from(studyEvents),
			orm.select().from(studyTasks),
			orm.select().from(studySessions),
			orm.select().from(resources),
			orm.select().from(stickyNotes)
		]);

		return {
			version: 1,
			exportedAt: new Date().toISOString(),
			tables: {
				appSettings: settingsRows,
				languages: languageRows,
				languageDisplaySettings: displayRows,
				classifications: classificationRows,
				vocabularyItems: vocabRows,
				flashcards: flashcardRows,
				reviewLogs: reviewLogRows,
				studySchedules: scheduleRows,
				studyEvents: eventRows,
				studyTasks: taskRows,
				studySessions: sessionRows,
				resources: resourceRows,
				stickyNotes: stickyNoteRows
			}
		};
	}

	async restoreSnapshotAtomically(payload: BrainBackupPayload): Promise<{
		backupPath: string | null;
		restoredCounts: Record<string, number>;
	}> {
		let backupPath: string | null = null;
		const dbFile = this.database.dbPath;
		if (dbFile !== ':memory:' && existsSync(dbFile)) {
			backupPath = `${dbFile}.pre-restore-${Date.now()}.bak`;
			copyFileSync(dbFile, backupPath);
		}

		const conn = this.database.connection;
		const orm = this.database.orm;
		const t = payload.tables;

		conn.exec('BEGIN IMMEDIATE');
		try {
			// Clear dependent tables in reverse foreign-key order (vault_documents kept intact and reconciled from Obsidian)
			await orm.delete(reviewLogs);
			await orm.delete(flashcards);
			await orm.delete(studySessions);
			await orm.delete(studyTasks);
			await orm.delete(studyEvents);
			await orm.delete(studySchedules);
			await orm.delete(resources);
			await orm.delete(stickyNotes);
			await orm.delete(vocabularyItems);
			await orm.delete(classifications);
			await orm.delete(languageDisplaySettings);
			await orm.delete(languages);
			await orm.delete(appSettings);

			if (t.appSettings.length) await orm.insert(appSettings).values(t.appSettings);
			if (t.languages.length) await orm.insert(languages).values(t.languages);
			if (t.languageDisplaySettings.length) {
				await orm.insert(languageDisplaySettings).values(t.languageDisplaySettings);
			}
			if (t.classifications.length) await orm.insert(classifications).values(t.classifications);
			if (t.vocabularyItems.length) {
				// Clear sourceDocumentId if that vault_document is not currently indexed on this machine
				await orm.insert(vocabularyItems).values(
					t.vocabularyItems.map((item) => ({ ...item, sourceDocumentId: null }))
				);
			}
			if (t.flashcards.length) await orm.insert(flashcards).values(t.flashcards);
			if (t.reviewLogs.length) await orm.insert(reviewLogs).values(t.reviewLogs);
			if (t.studySchedules.length) await orm.insert(studySchedules).values(t.studySchedules);
			if (t.studyEvents.length) await orm.insert(studyEvents).values(t.studyEvents);
			if (t.studyTasks.length) {
				await orm.insert(studyTasks).values(t.studyTasks.map((task) => ({ ...task, linkedDocumentId: null })));
			}
			if (t.studySessions.length) await orm.insert(studySessions).values(t.studySessions);
			if (t.resources.length) await orm.insert(resources).values(t.resources);
			if (t.stickyNotes.length) await orm.insert(stickyNotes).values(t.stickyNotes);

			conn.exec('COMMIT');
		} catch (error) {
			conn.exec('ROLLBACK');
			throw error;
		}

		return {
			backupPath,
			restoredCounts: {
				languages: t.languages.length,
				vocabularyItems: t.vocabularyItems.length,
				flashcards: t.flashcards.length,
				reviewLogs: t.reviewLogs.length,
				studyTasks: t.studyTasks.length,
				resources: t.resources.length,
				stickyNotes: t.stickyNotes.length
			}
		};
	}
}
