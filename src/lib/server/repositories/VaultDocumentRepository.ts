import { and, asc, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import { vaultDocuments, type VaultDocumentRow } from '$lib/server/db/schema';
import type { KanbanStatus, VaultDocType, VaultDocumentSummary } from '$lib/shared/contracts';
import { kanbanStatusSchema, vaultDocTypeSchema } from '$lib/shared/schemas';

function parseTags(raw: string): string[] {
	try {
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
	} catch {
		return [];
	}
}

function toSummary(row: VaultDocumentRow): VaultDocumentSummary {
	const docType = vaultDocTypeSchema.safeParse(row.docType);
	const status = kanbanStatusSchema.safeParse(row.kanbanStatus);
	return {
		id: row.id,
		languageId: row.languageId,
		relativePath: row.relativePath,
		docType: docType.success ? docType.data : 'note',
		title: row.title,
		level: row.level,
		kanbanStatus: status.success ? status.data : 'not_started',
		kanbanOrder: row.kanbanOrder,
		tags: parseTags(row.tagsJson),
		revisionDueAt: row.revisionDueAt,
		lastRevisedAt: row.lastRevisedAt,
		isLocked: row.isLocked,
		contentSha256: row.contentSha256,
		fileMtimeMs: row.fileMtimeMs,
		indexedAt: row.indexedAt
	};
}

export type UpsertVaultDocumentInput = {
	id: string;
	languageId: string | null;
	languageSlug: string;
	relativePath: string;
	docType: VaultDocType;
	title: string;
	level: string | null;
	kanbanStatus: KanbanStatus;
	tags: string[];
	revisionDueAt: number | null;
	contentSha256: string;
	fileMtimeMs: number;
	bodyForFts: string;
};

export class VaultDocumentRepository {
	constructor(private readonly database: DatabaseClient) {}

	async findById(id: string): Promise<VaultDocumentSummary | undefined> {
		const row = await this.database.orm.select().from(vaultDocuments).where(eq(vaultDocuments.id, id)).get();
		return row ? toSummary(row) : undefined;
	}

	async findByRelativePath(relativePath: string): Promise<VaultDocumentSummary | undefined> {
		const row = await this.database.orm
			.select()
			.from(vaultDocuments)
			.where(eq(vaultDocuments.relativePath, relativePath))
			.get();
		return row ? toSummary(row) : undefined;
	}

	async list(filters: { languageId?: string; docTypes?: VaultDocType[] } = {}): Promise<VaultDocumentSummary[]> {
		const conditions = [];
		if (filters.languageId) conditions.push(eq(vaultDocuments.languageId, filters.languageId));
		if (filters.docTypes?.length) conditions.push(inArray(vaultDocuments.docType, filters.docTypes));

		const query = this.database.orm.select().from(vaultDocuments);
		const rows = conditions.length
			? await query.where(and(...conditions)).orderBy(asc(vaultDocuments.kanbanOrder), desc(vaultDocuments.fileMtimeMs))
			: await query.orderBy(desc(vaultDocuments.fileMtimeMs));
		return rows.map(toSummary);
	}

	async countAll(): Promise<number> {
		const row = await this.database.orm
			.select({ count: sql<number>`count(*)` })
			.from(vaultDocuments)
			.get();
		return Number(row?.count ?? 0);
	}

	/**
	 * Rename-safe upsert: matches by stable frontmatter ID first so renaming/moving a file
	 * in Obsidian updates `relative_path` in place without severing FK references.
	 */
	async upsertDocument(input: UpsertVaultDocumentInput): Promise<VaultDocumentSummary> {
		const now = Date.now();
		const tagsJson = JSON.stringify(input.tags);

		const existingById = await this.findById(input.id);
		const existingByPath = existingById ? undefined : await this.findByRelativePath(input.relativePath);
		const target = existingById ?? existingByPath;

		if (target) {
			// If another stale row occupies the new path during a rename, remove the stale duplicate first.
			if (existingById && existingById.relativePath !== input.relativePath) {
				const colliding = await this.findByRelativePath(input.relativePath);
				if (colliding && colliding.id !== existingById.id) {
					await this.deleteById(colliding.id);
				}
			}

			await this.database.orm
				.update(vaultDocuments)
				.set({
					languageId: input.languageId,
					relativePath: input.relativePath,
					docType: input.docType,
					title: input.title,
					level: input.level,
					kanbanStatus: input.kanbanStatus,
					tagsJson,
					revisionDueAt: input.revisionDueAt,
					contentSha256: input.contentSha256,
					fileMtimeMs: input.fileMtimeMs,
					indexedAt: now
				})
				.where(eq(vaultDocuments.id, target.id));

			this.#upsertFts(target.id, input.languageSlug, input.title, input.tags.join(' '), input.bodyForFts);
			return (await this.findById(target.id))!;
		}

		await this.database.orm.insert(vaultDocuments).values({
			id: input.id,
			languageId: input.languageId,
			relativePath: input.relativePath,
			docType: input.docType,
			title: input.title,
			level: input.level,
			kanbanStatus: input.kanbanStatus,
			kanbanOrder: 0,
			tagsJson,
			revisionDueAt: input.revisionDueAt,
			lastRevisedAt: null,
			isLocked: false,
			contentSha256: input.contentSha256,
			fileMtimeMs: input.fileMtimeMs,
			indexedAt: now
		});

		this.#upsertFts(input.id, input.languageSlug, input.title, input.tags.join(' '), input.bodyForFts);
		return (await this.findById(input.id))!;
	}

	async setLocked(id: string, isLocked: boolean): Promise<VaultDocumentSummary | undefined> {
		const existing = await this.findById(id);
		if (!existing) return undefined;
		await this.database.orm.update(vaultDocuments).set({ isLocked }).where(eq(vaultDocuments.id, id));
		return this.findById(id);
	}

	async updateKanbanMetadata(
		id: string,
		patch: {
			kanbanStatus?: KanbanStatus;
			kanbanOrder?: number;
			level?: string | null;
			tags?: string[];
			revisionDueAt?: number | null;
			lastRevisedAt?: number | null;
			contentSha256?: string;
			fileMtimeMs?: number;
		}
	): Promise<VaultDocumentSummary | undefined> {
		const existing = await this.findById(id);
		if (!existing) return undefined;
		await this.database.orm
			.update(vaultDocuments)
			.set({
				...(patch.kanbanStatus !== undefined ? { kanbanStatus: patch.kanbanStatus } : {}),
				...(patch.kanbanOrder !== undefined ? { kanbanOrder: patch.kanbanOrder } : {}),
				...(patch.level !== undefined ? { level: patch.level } : {}),
				...(patch.tags !== undefined ? { tagsJson: JSON.stringify(patch.tags) } : {}),
				...(patch.revisionDueAt !== undefined ? { revisionDueAt: patch.revisionDueAt } : {}),
				...(patch.lastRevisedAt !== undefined ? { lastRevisedAt: patch.lastRevisedAt } : {}),
				...(patch.contentSha256 !== undefined ? { contentSha256: patch.contentSha256 } : {}),
				...(patch.fileMtimeMs !== undefined ? { fileMtimeMs: patch.fileMtimeMs } : {}),
				indexedAt: Date.now()
			})
			.where(eq(vaultDocuments.id, id));
		return this.findById(id);
	}

	async deleteById(id: string): Promise<void> {
		await this.database.orm.delete(vaultDocuments).where(eq(vaultDocuments.id, id));
		this.database.connection.prepare('DELETE FROM vault_fts WHERE doc_id = ?').run(id);
	}

	async deleteByRelativePath(relativePath: string): Promise<VaultDocumentSummary | undefined> {
		const existing = await this.findByRelativePath(relativePath);
		if (!existing) return undefined;
		await this.deleteById(existing.id);
		return existing;
	}

	async pruneMissingPaths(validRelativePaths: readonly string[]): Promise<number> {
		const staleRows = validRelativePaths.length
			? await this.database.orm
					.select({ id: vaultDocuments.id })
					.from(vaultDocuments)
					.where(notInArray(vaultDocuments.relativePath, [...validRelativePaths]))
			: await this.database.orm.select({ id: vaultDocuments.id }).from(vaultDocuments);

		for (const row of staleRows) {
			await this.deleteById(row.id);
		}
		return staleRows.length;
	}

	#upsertFts(docId: string, languageSlug: string, title: string, tags: string, body: string): void {
		this.database.connection.prepare('DELETE FROM vault_fts WHERE doc_id = ?').run(docId);
		this.database.connection
			.prepare('INSERT INTO vault_fts (doc_id, language_slug, title, tags, body) VALUES (?, ?, ?, ?, ?)')
			.run(docId, languageSlug, title, tags, body);
	}
}
