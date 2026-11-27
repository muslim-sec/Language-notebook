import { randomUUID } from 'node:crypto';
import type {
	FlashcardDeckResponse,
	FlashcardQueueItem,
	FlashcardRating,
	FlashcardReviewResult,
	VocabularyItemType
} from '$lib/shared/contracts';
import type { FlashcardRepository, FlashcardWithVocabRecord } from '$lib/server/repositories/FlashcardRepository';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import { FsrsDeckSession } from './FsrsDeckSession';

export class FlashcardNotFoundError extends Error {
	constructor(id: string) {
		super(`Flashcard "${id}" was not found.`);
	}
}

function startOfUtcDayMs(nowMs: number): number {
	const d = new Date(nowMs);
	return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export class FsrsService {
	readonly #session: FsrsDeckSession;

	constructor(
		private readonly flashcards: FlashcardRepository,
		private readonly languages: LanguageRepository,
		session = new FsrsDeckSession()
	) {
		this.#session = session;
	}

	async getDeck(
		filters: {
			languageSlug?: string;
			level?: string;
			tag?: string;
			itemType?: VocabularyItemType;
			dueOnly?: boolean;
			includeSuspended?: boolean;
			limit?: number;
		} = {},
		nowMs = Date.now()
	): Promise<FlashcardDeckResponse> {
		let languageId: string | undefined;
		if (filters.languageSlug) {
			const language = await this.languages.findBySlug(filters.languageSlug);
			if (!language) {
				return {
					cards: [],
					summary: {
						dueCount: 0,
						newCount: 0,
						learningCount: 0,
						reviewCount: 0,
						totalCount: 0,
						reviewedTodayCount: 0,
						availableLevels: [],
						availableTags: []
					}
				};
			}
			languageId = language.id;
		}

		const [allRecords, reviewedTodayCount] = await Promise.all([
			this.flashcards.listWithVocab({ languageId, includeSuspended: filters.includeSuspended }),
			this.flashcards.countReviewedSince(startOfUtcDayMs(nowMs), languageId)
		]);

		const levelSet = new Set<string>();
		const tagSet = new Set<string>();
		let dueCount = 0;
		let newCount = 0;
		let learningCount = 0;
		let reviewCount = 0;

		for (const rec of allRecords) {
			if (rec.cefrLevel) levelSet.add(rec.cefrLevel);
			for (const t of rec.tags) tagSet.add(t);
			if (!rec.suspended) {
				if (rec.dueAt <= nowMs) dueCount++;
				if (rec.state === 0) newCount++;
				else if (rec.state === 1 || rec.state === 3) learningCount++;
				else reviewCount++;
			}
		}

		const filtered = allRecords.filter((rec) => {
			if (filters.level && rec.cefrLevel !== filters.level) return false;
			if (filters.tag && !rec.tags.includes(filters.tag)) return false;
			if (filters.itemType && rec.itemType !== filters.itemType) return false;
			if (filters.dueOnly && rec.dueAt > nowMs) return false;
			return true;
		});

		const sliced = filters.limit ? filtered.slice(0, filters.limit) : filtered;
		const cards: FlashcardQueueItem[] = sliced.map((rec) => this.#toQueueItem(rec, nowMs));

		return {
			cards,
			summary: {
				dueCount,
				newCount,
				learningCount,
				reviewCount,
				totalCount: allRecords.length,
				reviewedTodayCount,
				availableLevels: [...levelSet].sort(),
				availableTags: [...tagSet].sort()
			}
		};
	}

	async submitReview(
		flashcardId: string,
		rating: FlashcardRating,
		nowMs = Date.now()
	): Promise<FlashcardReviewResult> {
		const existing = await this.flashcards.findByIdWithVocab(flashcardId);
		if (!existing) throw new FlashcardNotFoundError(flashcardId);

		const { update, log } = this.#session.scheduleReview(existing, rating, nowMs);
		const reviewLogId = randomUUID();
		const updated = await this.flashcards.applyReview(flashcardId, update, {
			id: reviewLogId,
			flashcardId,
			...log
		});

		if (!updated) throw new FlashcardNotFoundError(flashcardId);

		return {
			card: this.#toQueueItem(updated, nowMs),
			reviewLogId,
			nextDueAt: updated.dueAt,
			scheduledDays: updated.scheduledDays,
			state: updated.state
		};
	}

	async toggleSuspended(flashcardId: string, suspended: boolean, nowMs = Date.now()): Promise<FlashcardQueueItem> {
		const updated = await this.flashcards.setSuspended(flashcardId, suspended);
		if (!updated) throw new FlashcardNotFoundError(flashcardId);
		return this.#toQueueItem(updated, nowMs);
	}

	#toQueueItem(record: FlashcardWithVocabRecord, nowMs: number): FlashcardQueueItem {
		return {
			...record,
			intervalPreviews: this.#session.previewIntervals(record, nowMs)
		};
	}
}
