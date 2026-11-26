import type { GrammarKanbanBoardData, GrammarKanbanCard } from '$lib/shared/contracts';
import type { GrammarKanbanMoveInput } from '$lib/shared/schemas';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import type { VaultDocumentRepository } from '$lib/server/repositories/VaultDocumentRepository';
import { patchMarkdownFrontmatter } from '$lib/server/storage/FrontmatterPatcher';
import type { ObsidianVaultAdapter } from '$lib/server/storage/ObsidianVaultAdapter';
import type { VaultEventBus } from './VaultEventBus';
import { VaultDocumentLockedError, VaultDocumentNotFoundError } from './VaultService';

const MS_PER_DAY = 86_400_000;

export function computeOverdue(revisionDueAt: number | null, status: string, nowMs = Date.now()): {
	isOverdue: boolean;
	daysOverdue: number;
} {
	if (!revisionDueAt || status === 'revised') {
		return { isOverdue: false, daysOverdue: 0 };
	}
	const diff = nowMs - revisionDueAt;
	if (diff <= 0) {
		return { isOverdue: false, daysOverdue: 0 };
	}
	return { isOverdue: true, daysOverdue: Math.max(1, Math.floor(diff / MS_PER_DAY)) };
}

/** Manages the 5-stage Grammar Kanban synchronized cleanly with Obsidian YAML frontmatter. */
export class GrammarKanbanService {
	constructor(
		private readonly documents: VaultDocumentRepository,
		private readonly languages: LanguageRepository,
		private readonly adapter: ObsidianVaultAdapter,
		private readonly eventBus: VaultEventBus
	) {}

	async getBoard(
		languageSlug: string,
		filters: { level?: string; tag?: string; overdueOnly?: boolean } = {},
		nowMs = Date.now()
	): Promise<GrammarKanbanBoardData> {
		const language = await this.languages.findBySlug(languageSlug);
		if (!language) {
			return { cards: [], availableLevels: [], availableTags: [], overdueCount: 0 };
		}

		const docs = await this.documents.list({ languageId: language.id, docTypes: ['grammar'] });
		const levelsSet = new Set<string>();
		const tagsSet = new Set<string>();

		const enriched: GrammarKanbanCard[] = docs.map((doc) => {
			if (doc.level) levelsSet.add(doc.level);
			for (const tag of doc.tags) tagsSet.add(tag);
			const overdue = computeOverdue(doc.revisionDueAt, doc.kanbanStatus, nowMs);
			return { ...doc, ...overdue };
		});

		const overdueCount = enriched.filter((card) => card.isOverdue).length;

		const filtered = enriched.filter((card) => {
			if (filters.level && card.level !== filters.level) return false;
			if (filters.tag && !card.tags.includes(filters.tag)) return false;
			if (filters.overdueOnly && !card.isOverdue) return false;
			return true;
		});

		return {
			cards: filtered,
			availableLevels: [...levelsSet].sort(),
			availableTags: [...tagsSet].sort(),
			overdueCount
		};
	}

	async moveLesson(
		documentId: string,
		input: GrammarKanbanMoveInput,
		nowMs = Date.now()
	): Promise<{ card: GrammarKanbanCard; promptPractice: boolean }> {
		const existing = await this.documents.findById(documentId);
		if (!existing) throw new VaultDocumentNotFoundError(documentId);
		if (existing.isLocked) throw new VaultDocumentLockedError(existing.title);

		const snapshot = await this.adapter.readMarkdownFile(existing.relativePath);
		const stableId = snapshot.frontmatter.id ?? existing.id;

		const patchedContent = patchMarkdownFrontmatter(snapshot.rawContent, {
			id: stableId,
			status: input.status,
			level: input.level,
			tags: input.tags,
			revisionDueAt: input.revisionDueAt
		});

		const saved = await this.adapter.saveMarkdownFile(existing.relativePath, patchedContent, {
			baseSha256: snapshot.sha256,
			baseMtimeMs: snapshot.mtimeMs
		});

		const updated = await this.documents.updateKanbanMetadata(existing.id, {
			kanbanStatus: input.status,
			kanbanOrder: input.kanbanOrder ?? existing.kanbanOrder,
			level: input.level === undefined ? existing.level : input.level,
			tags: input.tags === undefined ? existing.tags : input.tags,
			revisionDueAt: input.revisionDueAt === undefined ? existing.revisionDueAt : input.revisionDueAt,
			lastRevisedAt: input.status === 'revised' ? nowMs : existing.lastRevisedAt,
			contentSha256: saved.sha256,
			fileMtimeMs: saved.mtimeMs
		});

		const finalDoc = updated!;
		this.eventBus.emit({
			type: 'upsert',
			documentId: finalDoc.id,
			relativePath: finalDoc.relativePath,
			languageId: finalDoc.languageId,
			timestamp: nowMs
		});

		const overdue = computeOverdue(finalDoc.revisionDueAt, finalDoc.kanbanStatus, nowMs);
		return {
			card: { ...finalDoc, ...overdue },
			promptPractice: input.status === 'done' && existing.kanbanStatus !== 'done'
		};
	}
}
