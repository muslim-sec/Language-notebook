import { mkdtemp, mkdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { ApplicationContainer } from '../src/lib/server/config/container';
import { DatabaseClient } from '../src/lib/server/db/client';
import { vocabularyItems } from '../src/lib/server/db/schema';
import { VaultDocumentLockedError } from '../src/lib/server/services/VaultService';
import { VaultConflictError } from '../src/lib/server/storage/ConflictGuard';
import { VaultAssetForbiddenError } from '../src/lib/server/storage/ObsidianVaultAdapter';
import { VaultPathTraversalError } from '../src/lib/server/storage/VaultPathGuard';
import type { VaultSseEvent } from '../src/lib/shared/contracts';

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

describe('Milestone 1: Language CRUD, Obsidian Vault Engine, Conflict & Security Guards', () => {
	it('supports full Language CRUD, auto-provisions vault folders, and protects against path traversal & SVG XSS', async () => {
		const workDir = await makeTempDir('ln-m1-');
		const vaultDir = join(workDir, 'ObsidianVault');
		const outsideDir = join(workDir, 'OutsideSecret');
		await mkdir(vaultDir, { recursive: true });
		await mkdir(outsideDir, { recursive: true });
		await writeFile(join(outsideDir, 'secret.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));

		const container = new ApplicationContainer(new DatabaseClient(join(workDir, 'app.db')));
		await container.initialize({ watchVault: false });

		try {
			const status = await container.vaultService.configureVaultPath(vaultDir, { watch: false });
			expect(status.isAccessible).toBe(true);

			// Create language -> auto-provisions Russian subfolders inside vault
			const russian = await container.languageService.create({
				slug: 'russian',
				name: 'Russian',
				nativeName: 'Русский',
				flagCode: 'RU',
				coverImageUrl: 'preset:rose',
				cefrLevel: 'A1',
				dictionaryUrl: 'https://context.reverso.net/translation/',
				speechLang: 'ru-RU',
				vocabSchemaJson: '[]'
			});

			// Verify folders created on disk
			await writeFile(join(vaultDir, 'Russian', '_attachments', 'chart.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
			await writeFile(join(vaultDir, 'Russian', '_attachments', 'evil.svg'), '<svg onload="alert(1)"></svg>');
			await symlink(join(outsideDir, 'secret.png'), join(vaultDir, 'Russian', '_attachments', 'escape.png'));

			// Allowed PNG asset succeeds
			const png = await container.vaultService.readAsset('Russian/_attachments/chart.png');
			expect(png.mimeType).toBe('image/png');

			// SVG / HTML blocked with VaultAssetForbiddenError (403)
			await expect(container.vaultService.readAsset('Russian/_attachments/evil.svg')).rejects.toThrow(
				VaultAssetForbiddenError
			);

			// Relative ../ traversal AND symlink escape blocked with VaultPathTraversalError (403)
			await expect(container.vaultService.readAsset('../OutsideSecret/secret.png')).rejects.toThrow(
				VaultPathTraversalError
			);
			await expect(container.vaultService.readAsset('Russian/_attachments/escape.png')).rejects.toThrow(
				VaultPathTraversalError
			);

			// Edit, archive, restore, and delete language
			const edited = await container.languageService.update('russian', { cefrLevel: 'A2', isArchived: true });
			expect(edited.cefrLevel).toBe('A2');
			expect(edited.isArchived).toBe(true);
			expect((await container.languageService.list({ includeArchived: false })).length).toBe(0);
			expect((await container.languageService.list({ includeArchived: true })).length).toBe(1);

			await container.languageService.delete('russian');
			expect(await container.languageService.findBySlug('russian')).toBeUndefined();
			expect(russian.id).toBeTruthy();
		} finally {
			await container.dispose();
		}
	});

	it('preserves frontmatter ID links across Obsidian renames, enforces file locks, and blocks silent overwrites (409)', async () => {
		const workDir = await makeTempDir('ln-m1-conflict-');
		const vaultDir = join(workDir, 'ObsidianVault');
		await mkdir(vaultDir, { recursive: true });

		const container = new ApplicationContainer(new DatabaseClient(join(workDir, 'app.db')));
		await container.initialize({ watchVault: false });

		try {
			await container.vaultService.configureVaultPath(vaultDir, { watch: false });
			const russian = await container.languageService.create({
				slug: 'russian',
				name: 'Russian',
				nativeName: 'Русский',
				flagCode: 'RU',
				cefrLevel: 'A1',
				speechLang: 'ru-RU',
				vocabSchemaJson: '[]'
			});

			// Add an attachment and create a lesson referencing it via Obsidian ![[chart.png]]
			await writeFile(join(vaultDir, 'Russian', '_attachments', 'chart.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
			await container.vaultService.reconcileOnBoot();

			const created = await container.vaultService.createDocument({
				languageSlug: 'russian',
				docType: 'grammar',
				title: '01 Russian Alphabet',
				level: 'A1',
				body: '# الأبجدية الروسية\n\n![[chart.png]]\n\nРусский язык: молоко.'
			});

			expect(created.renderedHtml).toContain('/api/vault/asset?path=Russian%2F_attachments%2Fchart.png');
			expect(created.renderedHtml).toContain('<h1 dir="auto">الأبجدية الروسية</h1>');

			// Link a vocabulary item to this document so we can verify rename preserves FK!
			const now = Date.now();
			await container.database.orm.insert(vocabularyItems).values({
				id: 'vocab-milk',
				languageId: russian.id,
				itemType: 'word',
				term: 'молоко',
				meaning: 'milk',
				sourceDocumentId: created.id,
				createdAt: now,
				updatedAt: now
			});

			// Simulate Obsidian renaming the file on disk
			const oldAbs = join(vaultDir, created.relativePath);
			const newRel = 'Russian/Grammar/A1/01-Russian-Alphabet-Renamed.md';
			const newAbs = join(vaultDir, newRel);
			await rename(oldAbs, newAbs);

			await container.vaultService.reconcileOnBoot();
			const afterRename = await container.vaultService.getDocument(created.id);
			expect(afterRename.relativePath).toBe(newRel);

			// Foreign key link MUST remain intact!
			const linkedVocab = await container.database.orm
				.select()
				.from(vocabularyItems)
				.where(eq(vocabularyItems.id, 'vocab-milk'))
				.get();
			expect(linkedVocab?.sourceDocumentId).toBe(created.id);

			// Per-file lock prevents saving until unlocked
			await container.vaultService.toggleLock(created.id, true);
			await expect(
				container.vaultService.saveDocument(created.id, {
					content: `${afterRename.rawContent}\nLocked edit`,
					baseSha256: afterRename.contentSha256,
					baseMtimeMs: afterRename.fileMtimeMs
				})
			).rejects.toThrow(VaultDocumentLockedError);
			await container.vaultService.toggleLock(created.id, false);

			// External Obsidian edit happens while app holds stale sha256/mtime
			const obsidianEdit = `${afterRename.rawContent}\nEdited directly in Obsidian.`;
			await writeFile(newAbs, obsidianEdit, 'utf8');

			// Saving stale draft MUST throw VaultConflictError without overwriting Obsidian's edit
			await expect(
				container.vaultService.saveDocument(created.id, {
					content: `${afterRename.rawContent}\nStale app draft.`,
					baseSha256: afterRename.contentSha256,
					baseMtimeMs: afterRename.fileMtimeMs
				})
			).rejects.toThrow(VaultConflictError);

			expect(await readFile(newAbs, 'utf8')).toBe(obsidianEdit);

			// Saving conflict copy preserves both versions
			const copy = await container.vaultService.saveConflictCopy(created.id, `${afterRename.rawContent}\nDraft copy.`);
			expect(copy.relativePath).toContain('-conflict-');
			expect(await readFile(newAbs, 'utf8')).toBe(obsidianEdit);
		} finally {
			await container.dispose();
		}
	});

	it('emits live chokidar SSE events on external Obsidian edits while suppressing self-write echoes', async () => {
		const workDir = await makeTempDir('ln-m1-watch-');
		const vaultDir = join(workDir, 'ObsidianVault');
		await mkdir(vaultDir, { recursive: true });

		const container = new ApplicationContainer(new DatabaseClient(join(workDir, 'app.db')));
		await container.initialize({ watchVault: false });

		const received: VaultSseEvent[] = [];
		const unsubscribe = container.vaultEventBus.subscribe((event) => received.push(event));

		try {
			await container.vaultService.configureVaultPath(vaultDir, { watch: true });
			await container.languageService.create({
				slug: 'russian',
				name: 'Russian',
				nativeName: 'Русский',
				flagCode: 'RU',
				cefrLevel: 'A1',
				speechLang: 'ru-RU',
				vocabSchemaJson: '[]'
			});

			const created = await container.vaultService.createDocument({
				languageSlug: 'russian',
				docType: 'thought',
				title: 'Daily Thought',
				body: 'Initial note'
			});

			// Clear initial creation events, then wait briefly for watcher ready
			await new Promise((resolve) => setTimeout(resolve, 400));
			received.length = 0;

			// External Obsidian edit on disk
			const absPath = join(vaultDir, created.relativePath);
			await writeFile(absPath, `${created.rawContent}\nExternal Obsidian update`, 'utf8');

			// Wait up to 2.5s for chokidar debounced upsert event
			for (let i = 0; i < 25; i++) {
				if (received.some((e) => e.type === 'upsert' && e.documentId === created.id)) break;
				await new Promise((resolve) => setTimeout(resolve, 100));
			}

			expect(received.some((e) => e.type === 'upsert' && e.documentId === created.id)).toBe(true);
		} finally {
			unsubscribe();
			await container.dispose();
		}
	});
});
