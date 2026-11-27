import { createHash, randomUUID } from 'node:crypto';
import { basename, dirname, extname } from 'node:path';
import type {
	Language,
	VaultDocType,
	VaultDocumentDetail,
	VaultDocumentSummary,
	VaultStatus
} from '$lib/shared/contracts';
import type { VaultDocCreateInput, VaultDocSaveInput } from '$lib/shared/schemas';
import { renderMarkdownPreview } from '$lib/shared/markdown';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import type { SettingsRepository } from '$lib/server/repositories/SettingsRepository';
import type { VaultDocumentRepository } from '$lib/server/repositories/VaultDocumentRepository';
import { buildMarkdownDocument } from '$lib/server/storage/FrontmatterParser';
import { patchMarkdownFrontmatter } from '$lib/server/storage/FrontmatterPatcher';
import {
	folderForDocType,
	inferDocTypeFromPath,
	inferLanguageSlugFromPath,
	type AssetFileResult,
	type ObsidianVaultAdapter
} from '$lib/server/storage/ObsidianVaultAdapter';
import { buildStarterGrammarLessons } from './starterLessons';
import { VaultNotAccessibleError } from '$lib/server/storage/VaultPathGuard';
import type { VaultEventBus } from './VaultEventBus';

const VAULT_ROOT_KEY = 'vault.rootPath';

export class VaultDocumentNotFoundError extends Error {
	constructor(id: string) {
		super(`Vault document "${id}" was not found.`);
	}
}

export class VaultDocumentLockedError extends Error {
	constructor(title: string) {
		super(`"${title}" is locked against editing. Unlock it first before saving changes.`);
	}
}

function deterministicPathId(relativePath: string): string {
	return `path-${createHash('sha256').update(relativePath, 'utf8').digest('hex').slice(0, 24)}`;
}

function sanitizeFilename(title: string): string {
	const cleaned = title
		.trim()
		.replace(/[\\/:*?"<>|]+/g, ' ')
		.replace(/\s+/g, ' ')
		.slice(0, 96);
	return cleaned || `Untitled-${Date.now()}`;
}

/** Coordinates Obsidian vault scanning, live watching, conflict-safe quick editing, and asset access. */
export class VaultService {
	#configuredPath: string | null = null;
	#isAccessible = false;
	#lastError: string | null = null;

	constructor(
		private readonly adapter: ObsidianVaultAdapter,
		private readonly documents: VaultDocumentRepository,
		private readonly languages: LanguageRepository,
		private readonly settings: SettingsRepository,
		private readonly eventBus: VaultEventBus
	) {}

	async initializeFromSettings(options: { watch?: boolean } = { watch: true }): Promise<void> {
		const map = await this.settings.getGlobalValues([VAULT_ROOT_KEY]);
		const savedPath = map.get(VAULT_ROOT_KEY) ?? process.env.LANGUAGE_NOTEBOOK_VAULT_PATH ?? null;
		this.#configuredPath = savedPath && savedPath.trim() ? savedPath.trim() : null;
		if (!this.#configuredPath) {
			this.#isAccessible = false;
			this.#lastError = null;
			return;
		}
		await this.#activateVault(this.#configuredPath, options.watch ?? true);
	}

	async configureVaultPath(vaultRootPath: string | null, options: { watch?: boolean } = { watch: true }): Promise<VaultStatus> {
		this.#configuredPath = vaultRootPath;
		await this.settings.upsertGlobalValues([[VAULT_ROOT_KEY, vaultRootPath ?? '']]);

		if (!vaultRootPath) {
			await this.adapter.setVaultRoot(null);
			await this.documents.pruneMissingPaths([]);
			this.#isAccessible = false;
			this.#lastError = null;
			this.eventBus.emit({ type: 'reindex', timestamp: Date.now() });
			return this.getStatus();
		}

		await this.#activateVault(vaultRootPath, options.watch ?? true);

		// Auto-provision folders for all existing active languages once vault is connected
		if (this.#isAccessible) {
			const allLanguages = await this.languages.list({ includeArchived: false });
			for (const language of allLanguages) {
				await this.adapter.ensureLanguageFolders(language.name);
			}
		}

		return this.getStatus();
	}

	async provisionLanguageFolders(languageName: string): Promise<void> {
		if (!this.#isAccessible) return;
		await this.adapter.ensureLanguageFolders(languageName);
	}

	/**
	 * Idempotently provisions universal starter grammar lessons (Alphabet & Pronunciation, Slang & Insults)
	 * inside `<Vault>/<Language>/Grammar/` without overwriting any existing notes.
	 */
	async provisionStarterGrammarLessons(language: Pick<Language, 'slug' | 'name' | 'nativeName'>): Promise<void> {
		if (!this.#isAccessible) return;
		const existing = await this.listDocuments({ languageSlug: language.slug, docTypes: ['grammar'] });
		const existingTags = new Set(existing.flatMap((doc) => doc.tags.map((t) => t.toLowerCase())));
		const existingTitles = new Set(existing.map((doc) => doc.title.trim().toLowerCase()));

		for (const template of buildStarterGrammarLessons(language)) {
			if (existingTags.has(template.key) || existingTitles.has(template.title.toLowerCase())) {
				continue;
			}
			const created = await this.createDocument({
				languageSlug: language.slug,
				docType: 'grammar',
				title: template.title,
				level: template.level,
				body: template.body
			});
			const patched = patchMarkdownFrontmatter(created.rawContent, { tags: template.tags });
			await this.adapter.saveMarkdownFile(created.relativePath, patched, {
				baseSha256: created.contentSha256,
				baseMtimeMs: created.fileMtimeMs
			});
			await this.indexSingleFile(created.relativePath);
		}
	}

	async getStatus(): Promise<VaultStatus> {
		return {
			vaultRootPath: this.#configuredPath,
			isConfigured: Boolean(this.#configuredPath),
			isAccessible: this.#isAccessible,
			documentCount: await this.documents.countAll(),
			error: this.#lastError
		};
	}

	async reconcileOnBoot(): Promise<{ indexed: number; pruned: number }> {
		if (!this.#configuredPath) return { indexed: 0, pruned: 0 };
		const { markdownFiles } = await this.adapter.scanVault();
		for (const relativePath of markdownFiles) {
			await this.indexSingleFile(relativePath);
		}
		const pruned = await this.documents.pruneMissingPaths(markdownFiles);
		this.eventBus.emit({ type: 'reindex', timestamp: Date.now() });
		return { indexed: markdownFiles.length, pruned };
	}

	async indexSingleFile(relativePath: string): Promise<VaultDocumentSummary> {
		const snapshot = await this.adapter.readMarkdownFile(relativePath);
		const allLanguages = await this.languages.list({ includeArchived: true });

		const frontmatterLang = snapshot.frontmatter.language;
		const inferredSlug = frontmatterLang ?? inferLanguageSlugFromPath(snapshot.relativePath);
		const matchedLanguage = inferredSlug
			? allLanguages.find(
					(lang) =>
						lang.slug.toLowerCase() === inferredSlug || lang.name.toLowerCase() === inferredSlug
				)
			: undefined;

		const id = snapshot.frontmatter.id ?? deterministicPathId(snapshot.relativePath);
		const docType = snapshot.frontmatter.docType ?? inferDocTypeFromPath(snapshot.relativePath);
		const fallbackTitle = basename(snapshot.relativePath, extname(snapshot.relativePath));
		const title = snapshot.frontmatter.title ?? fallbackTitle;

		return this.documents.upsertDocument({
			id,
			languageId: matchedLanguage?.id ?? null,
			languageSlug: matchedLanguage?.slug ?? inferredSlug ?? 'global',
			relativePath: snapshot.relativePath,
			docType,
			title,
			level: snapshot.frontmatter.level ?? null,
			kanbanStatus: snapshot.frontmatter.status ?? 'not_started',
			tags: snapshot.frontmatter.tags,
			revisionDueAt: snapshot.frontmatter.revisionDueAt ?? null,
			contentSha256: snapshot.sha256,
			fileMtimeMs: snapshot.mtimeMs,
			bodyForFts: snapshot.bodyMarkdown
		});
	}

	async listDocuments(filters: { languageSlug?: string; docTypes?: VaultDocType[] } = {}): Promise<VaultDocumentSummary[]> {
		let languageId: string | undefined;
		if (filters.languageSlug) {
			const language = await this.languages.findBySlug(filters.languageSlug);
			if (!language) return [];
			languageId = language.id;
		}
		return this.documents.list({ languageId, docTypes: filters.docTypes });
	}

	async getDocument(id: string): Promise<VaultDocumentDetail> {
		const summary = await this.documents.findById(id);
		if (!summary) throw new VaultDocumentNotFoundError(id);

		const snapshot = await this.adapter.readMarkdownFile(summary.relativePath);
		const refreshed =
			snapshot.sha256 !== summary.contentSha256 || snapshot.mtimeMs !== summary.fileMtimeMs
				? await this.indexSingleFile(summary.relativePath)
				: summary;

		return {
			...refreshed,
			rawContent: snapshot.rawContent,
			bodyMarkdown: snapshot.bodyMarkdown,
			renderedHtml: renderMarkdownPreview(snapshot.bodyMarkdown, {
				docRelativePath: refreshed.relativePath,
				resolveAsset: (target, docPath) => this.adapter.resolveEmbedAssetPath(target, docPath)
			})
		};
	}

	async createDocument(input: VaultDocCreateInput): Promise<VaultDocumentDetail> {
		if (!this.#isAccessible) {
			throw new VaultNotAccessibleError('Connect an Obsidian vault folder in Settings before creating Markdown files.');
		}
		const language = await this.languages.findBySlug(input.languageSlug);
		if (!language) {
			throw new Error(`Language "${input.languageSlug}" was not found.`);
		}

		await this.adapter.ensureLanguageFolders(language.name);
		const id = randomUUID();
		const targetDir = folderForDocType(language.name, input.docType, input.level);
		const baseName = sanitizeFilename(input.title);
		let relativePath = `${targetDir}/${baseName}.md`;

		// Avoid clobbering an existing file with the same title
		if (await this.documents.findByRelativePath(relativePath)) {
			relativePath = `${targetDir}/${baseName}-${id.slice(0, 6)}.md`;
		}

		const content = buildMarkdownDocument({
			id,
			languageSlug: language.slug,
			docType: input.docType,
			title: input.title,
			level: input.level ?? language.cefrLevel,
			body: input.body
		});

		const snapshot = await this.adapter.createMarkdownFile(relativePath, content);
		const summary = await this.indexSingleFile(snapshot.relativePath);
		this.eventBus.emit({
			type: 'upsert',
			documentId: summary.id,
			relativePath: summary.relativePath,
			languageId: summary.languageId,
			timestamp: Date.now()
		});
		return this.getDocument(summary.id);
	}

	async saveDocument(id: string, input: VaultDocSaveInput): Promise<VaultDocumentDetail> {
		const existing = await this.documents.findById(id);
		if (!existing) throw new VaultDocumentNotFoundError(id);
		if (existing.isLocked) throw new VaultDocumentLockedError(existing.title);

		const snapshot = await this.adapter.saveMarkdownFile(existing.relativePath, input.content, {
			baseSha256: input.baseSha256,
			baseMtimeMs: input.baseMtimeMs,
			forceOverwrite: input.forceOverwrite
		});

		const summary = await this.indexSingleFile(snapshot.relativePath);
		this.eventBus.emit({
			type: 'upsert',
			documentId: summary.id,
			relativePath: summary.relativePath,
			languageId: summary.languageId,
			timestamp: Date.now()
		});
		return this.getDocument(summary.id);
	}

	async saveConflictCopy(id: string, content: string): Promise<VaultDocumentDetail> {
		const existing = await this.documents.findById(id);
		if (!existing) throw new VaultDocumentNotFoundError(id);
		const dir = dirname(existing.relativePath);
		const stem = basename(existing.relativePath, extname(existing.relativePath));
		const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
		const copyPath = `${dir === '.' ? '' : `${dir}/`}${stem}-conflict-${stamp}.md`;
		const snapshot = await this.adapter.createMarkdownFile(copyPath, content);
		const summary = await this.indexSingleFile(snapshot.relativePath);
		this.eventBus.emit({
			type: 'upsert',
			documentId: summary.id,
			relativePath: summary.relativePath,
			languageId: summary.languageId,
			timestamp: Date.now()
		});
		return this.getDocument(summary.id);
	}

	async toggleLock(id: string, isLocked: boolean): Promise<VaultDocumentSummary> {
		const updated = await this.documents.setLocked(id, isLocked);
		if (!updated) throw new VaultDocumentNotFoundError(id);
		return updated;
	}

	async readAsset(relativePath: string): Promise<AssetFileResult> {
		return this.adapter.readAllowedAsset(relativePath);
	}

	async dispose(): Promise<void> {
		await this.adapter.stopWatching();
	}

	async #activateVault(vaultRootPath: string, watch: boolean): Promise<void> {
		try {
			await this.adapter.setVaultRoot(vaultRootPath);
			this.#isAccessible = true;
			this.#lastError = null;
			await this.reconcileOnBoot();

			if (watch) {
				await this.adapter.startWatching({
					onUpsert: async (relPath) => {
						const summary = await this.indexSingleFile(relPath);
						this.eventBus.emit({
							type: 'upsert',
							documentId: summary.id,
							relativePath: summary.relativePath,
							languageId: summary.languageId,
							timestamp: Date.now()
						});
					},
					onDelete: async (relPath) => {
						const deleted = await this.documents.deleteByRelativePath(relPath);
						if (deleted) {
							this.eventBus.emit({
								type: 'delete',
								documentId: deleted.id,
								relativePath: deleted.relativePath,
								languageId: deleted.languageId,
								timestamp: Date.now()
							});
						}
					}
				});
			}
		} catch (error) {
			this.#isAccessible = false;
			this.#lastError = error instanceof Error ? error.message : 'Unable to open Obsidian vault directory.';
		}
	}
}
