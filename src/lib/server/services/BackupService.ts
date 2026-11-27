import { brainBackupSchema, type BrainBackupPayload } from '$lib/shared/schemas';
import type { BackupRepository } from '$lib/server/repositories/BackupRepository';
import type { VaultService } from './VaultService';

export class InvalidBackupPayloadError extends Error {
	constructor(message: string) {
		super(message);
	}
}

export class BackupService {
	constructor(
		private readonly backupRepo: BackupRepository,
		private readonly vaultService: VaultService
	) {}

	async exportJson(): Promise<{ filename: string; contentType: string; body: string; payload: BrainBackupPayload }> {
		const payload = await this.backupRepo.exportSnapshot();
		const stamp = payload.exportedAt.slice(0, 10);
		return {
			filename: `language-notebook-brain-${stamp}.json`,
			contentType: 'application/json; charset=utf-8',
			body: `${JSON.stringify(payload, null, 2)}\n`,
			payload
		};
	}

	async exportMarkdownDigest(): Promise<{ filename: string; contentType: string; body: string }> {
		const payload = await this.backupRepo.exportSnapshot();
		const stamp = payload.exportedAt.slice(0, 10);
		const t = payload.tables;
		const langById = new Map(t.languages.map((l) => [l.id, l]));

		const lines: string[] = [
			`# Language Notebook — Brain Export (${stamp})`,
			'',
			`- Exported at: \`${payload.exportedAt}\``,
			`- Languages: ${t.languages.length}`,
			`- Vocabulary & Idioms: ${t.vocabularyItems.filter((v) => v.deletedAt === null).length}`,
			`- Flashcards: ${t.flashcards.length} (${t.reviewLogs.length} FSRS reviews)`,
			`- Study Tasks: ${t.studyTasks.length} · Schedules: ${t.studySchedules.length} · Resources: ${t.resources.length}`,
			''
		];

		for (const lang of t.languages) {
			lines.push(`## ${lang.name} (${lang.cefrLevel})`);
			const langVocab = t.vocabularyItems.filter((v) => v.languageId === lang.id && v.deletedAt === null);
			if (langVocab.length > 0) {
				lines.push('', '### Vocabulary & Idioms', '', '| Term | Meaning | Type | Level |', '| --- | --- | --- | --- |');
				for (const item of langVocab) {
					lines.push(
						`| ${item.term.replaceAll('|', '\\|')} | ${item.meaning.replaceAll('|', '\\|')} | ${item.itemType} | ${item.cefrLevel ?? ''} |`
					);
				}
			}
			const langResources = t.resources.filter((r) => r.languageId === lang.id);
			if (langResources.length > 0) {
				lines.push('', '### Resources', '');
				for (const r of langResources) {
					lines.push(`- [${r.category}] [${r.title}](${r.url})`);
				}
			}
			lines.push('');
		}

		if (t.studyTasks.length > 0) {
			lines.push('## Study Tasks', '');
			for (const task of t.studyTasks) {
				const langName = task.languageId ? langById.get(task.languageId)?.name : 'Global';
				lines.push(`- [${task.isCompleted ? 'x' : ' '}] (${langName ?? 'Global'}) ${task.title}`);
			}
			lines.push('');
		}

		return {
			filename: `language-notebook-brain-${stamp}.md`,
			contentType: 'text/markdown; charset=utf-8',
			body: `${lines.join('\n')}\n`
		};
	}

	async restoreFromJson(rawUnknown: unknown): Promise<{
		backupPath: string | null;
		restoredCounts: Record<string, number>;
	}> {
		const parsed = brainBackupSchema.safeParse(rawUnknown);
		if (!parsed.success) {
			throw new InvalidBackupPayloadError(
				parsed.error.issues[0]?.message ?? 'Backup JSON does not match Language Notebook v1 schema.'
			);
		}
		const result = await this.backupRepo.restoreSnapshotAtomically(parsed.data);
		await this.vaultService.initializeFromSettings({ watch: false });
		return result;
	}
}
