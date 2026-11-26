import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ApplicationContainer } from '../src/lib/server/config/container';
import { DatabaseClient } from '../src/lib/server/db/client';
import { VaultDocumentLockedError } from '../src/lib/server/services/VaultService';
import { MalformedFrontmatterError, patchMarkdownFrontmatter } from '../src/lib/server/storage/FrontmatterPatcher';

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

describe('Milestone 2: FrontmatterPatcher & 5-Stage Grammar Kanban', () => {
	it('preserves Arabic/Russian UTF-8 Markdown bodies byte-for-byte and keeps unknown YAML keys & comments', () => {
		const body = [
			'# قواعد اللغة الروسية — الحالات الإعرابية',
			'',
			'هذا الدرس يشرح حالة المفعول به مع أمثلة روسية:',
			'',
			'| Русский | النطق | المعنى |',
			'| --- | --- | --- |',
			'| Я пью молокó. | ya pyu malakó | أنا أشرب الحليب. |',
			'| Привéт, друг! | privét, drug | مرحباً يا صديقي! |',
			'',
			'```text',
			'  keep exact   spacing and trailing newline',
			'```',
			''
		].join('\n');

		const original = [
			'---',
			'# Keep this Obsidian author comment',
			'id: doc-ru-cases-01',
			'language: russian',
			'doc_type: grammar',
			'status: not_started',
			'level: A1',
			'custom_obsidian_plugin: keep-me-intact',
			'tags:',
			'  - cases',
			'  - nouns',
			'---',
			body
		].join('\n');

		const patched = patchMarkdownFrontmatter(original, {
			status: 'to_revise',
			level: 'A2',
			tags: ['cases', 'accusative'],
			revisionDueAt: Date.UTC(2026, 4, 15, 9, 0, 0)
		});

		const splitIdx = patched.indexOf('\n---\n');
		expect(splitIdx).toBeGreaterThan(0);
		const patchedHeader = patched.slice(0, splitIdx);
		const patchedBody = patched.slice(splitIdx + 5);

		// Body must be byte-for-byte identical
		expect(Buffer.from(patchedBody, 'utf8').equals(Buffer.from(body, 'utf8'))).toBe(true);
		// Existing comments and custom keys must remain intact
		expect(patchedHeader).toContain('# Keep this Obsidian author comment');
		expect(patchedHeader).toContain('custom_obsidian_plugin: keep-me-intact');
		expect(patchedHeader).toContain('status: to_revise');
		expect(patchedHeader).toContain('level: A2');
		expect(patchedHeader).toContain('revision_due_at: 2026-05-15');
		expect(patchedHeader).toContain('accusative');
	});

	it('prepends frontmatter cleanly when missing and rejects malformed YAML with MalformedFrontmatterError', () => {
		const plainMarkdown = '# الدرس الأول\n\nПривет мир!\n';
		const withFrontmatter = patchMarkdownFrontmatter(plainMarkdown, {
			id: 'doc-new-1',
			language: 'russian',
			docType: 'grammar',
			status: 'in_progress',
			level: 'A1'
		});
		expect(withFrontmatter).toContain('status: in_progress');
		expect(withFrontmatter.endsWith(plainMarkdown)).toBe(true);

		const malformed = '---\ntitle: [unclosed bracket\nstatus: done\n---\n# Body\n';
		expect(() => patchMarkdownFrontmatter(malformed, { status: 'revised' })).toThrow(MalformedFrontmatterError);
	});

	it('persists Kanban moves to disk YAML, computes overdue status, prompts practice on Done, and respects file locks', async () => {
		const workDir = await makeTempDir('ln-m2-');
		const vaultDir = join(workDir, 'ObsidianVault');
		await mkdir(vaultDir, { recursive: true });
		const dbPath = join(workDir, 'app.db');

		const container = new ApplicationContainer(new DatabaseClient(dbPath));
		await container.initialize({ watchVault: false });

		let lessonId = '';
		let lessonRelPath = '';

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

			const originalBody = '# الحالة الاسمية\n\nЭто стол и книга.\n';
			const created = await container.vaultService.createDocument({
				languageSlug: 'russian',
				docType: 'grammar',
				title: '01 Nominative Case',
				level: 'A1',
				body: originalBody
			});
			lessonId = created.id;
			lessonRelPath = created.relativePath;

			// Move to 'done' -> should set promptPractice: true
			const doneResult = await container.grammarKanbanService.moveLesson(lessonId, {
				status: 'done',
				tags: ['cases', 'beginner']
			});
			expect(doneResult.card.kanbanStatus).toBe('done');
			expect(doneResult.promptPractice).toBe(true);

			// Move to 'to_revise' with a past date -> should be overdue
			const pastDue = Date.now() - 3 * 86_400_000;
			const overdueResult = await container.grammarKanbanService.moveLesson(lessonId, {
				status: 'to_revise',
				revisionDueAt: pastDue
			});
			expect(overdueResult.card.kanbanStatus).toBe('to_revise');
			expect(overdueResult.card.isOverdue).toBe(true);
			expect(overdueResult.card.daysOverdue).toBeGreaterThanOrEqual(2);
			expect(overdueResult.promptPractice).toBe(false);

			// Verify disk file has updated YAML frontmatter and untouched body
			const diskText = await readFile(join(vaultDir, lessonRelPath), 'utf8');
			expect(diskText).toContain('status: to_revise');
			expect(diskText).toContain('revision_due_at:');
			expect(diskText.endsWith(originalBody)).toBe(true);

			// Filter board by CEFR, tag, and overdueOnly
			const filtered = await container.grammarKanbanService.getBoard('russian', {
				level: 'A1',
				tag: 'cases',
				overdueOnly: true
			});
			expect(filtered.cards.length).toBe(1);
			expect(filtered.overdueCount).toBe(1);
			expect(filtered.availableTags).toContain('cases');

			// Lock the document -> Kanban move must throw VaultDocumentLockedError
			await container.vaultService.toggleLock(lessonId, true);
			await expect(
				container.grammarKanbanService.moveLesson(lessonId, { status: 'revised' })
			).rejects.toThrow(VaultDocumentLockedError);
		} finally {
			await container.dispose();
		}

		// Re-boot fresh container on same SQLite + Vault -> Kanban state must persist via disk reconciliation
		const rebooted = new ApplicationContainer(new DatabaseClient(dbPath));
		await rebooted.initialize({ watchVault: false });
		try {
			const boardAfterRestart = await rebooted.grammarKanbanService.getBoard('russian');
			const card = boardAfterRestart.cards.find((c) => c.id === lessonId);
			expect(card).toBeDefined();
			expect(card?.kanbanStatus).toBe('to_revise');
			expect(card?.isOverdue).toBe(true);
			expect(card?.tags).toContain('cases');
		} finally {
			await rebooted.dispose();
		}
	});
});
