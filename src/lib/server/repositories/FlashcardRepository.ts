import { and, asc, eq, gte, isNull, sql } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import {
	flashcards,
	languages,
	reviewLogs,
	vocabularyItems,
	type FlashcardRow,
	type ReviewLogRow
} from '$lib/server/db/schema';
import type { FlashcardStateCode, VocabularyItemType } from '$lib/shared/contracts';
import { parseStringArray, parseStringRecord } from './jsonHelpers';

export type FlashcardWithVocabRecord = {
	id: string;
	vocabularyId: string;
	languageId: string;
	languageSlug: string;
	speechLang: string;
	cardType: string;
	state: FlashcardStateCode;
	dueAt: number;
	stability: number;
	difficulty: number;
	elapsedDays: number;
	scheduledDays: number;
	learningSteps: number;
	reps: number;
	lapses: number;
	lastReviewAt: number | null;
	suspended: boolean;
	itemType: VocabularyItemType;
	term: string;
	meaning: string;
	phonetic: string | null;
	exampleSentence: string | null;
	exampleTranslation: string | null;
	cefrLevel: string | null;
	audioPath: string | null;
	metadata: Record<string, string>;
	tags: string[];
};

export type FlashcardScheduleUpdate = {
	state: FlashcardStateCode;
	dueAt: number;
	stability: number;
	difficulty: number;
	elapsedDays: number;
	scheduledDays: number;
	learningSteps: number;
	reps: number;
	lapses: number;
	lastReviewAt: number;
};

export type InsertReviewLogInput = {
	id: string;
	flashcardId: string;
	rating: number;
	state: number;
	dueAt: number;
	stability: number;
	difficulty: number;
	elapsedDays: number;
	lastElapsedDays: number;
	scheduledDays: number;
	reviewedAt: number;
};

function clampState(value: number): FlashcardStateCode {
	if (value === 1 || value === 2 || value === 3) return value;
	return 0;
}

export class FlashcardRepository {
	constructor(private readonly database: DatabaseClient) {}

	async findByIdWithVocab(id: string): Promise<FlashcardWithVocabRecord | undefined> {
		const row = await this.database.orm
			.select({
				card: flashcards,
				vocab: vocabularyItems,
				languageSlug: languages.slug,
				speechLang: languages.speechLang
			})
			.from(flashcards)
			.innerJoin(vocabularyItems, eq(flashcards.vocabularyId, vocabularyItems.id))
			.innerJoin(languages, eq(flashcards.languageId, languages.id))
			.where(and(eq(flashcards.id, id), isNull(vocabularyItems.deletedAt)))
			.get();

		if (!row) return undefined;
		return this.#mapJoined(row.card, row.vocab, row.languageSlug, row.speechLang);
	}

	async listWithVocab(filters: { languageId?: string; includeSuspended?: boolean } = {}): Promise<FlashcardWithVocabRecord[]> {
		const conditions = [isNull(vocabularyItems.deletedAt)];
		if (filters.languageId) {
			conditions.push(eq(flashcards.languageId, filters.languageId));
		}
		if (!filters.includeSuspended) {
			conditions.push(eq(flashcards.suspended, false));
		}

		const rows = await this.database.orm
			.select({
				card: flashcards,
				vocab: vocabularyItems,
				languageSlug: languages.slug,
				speechLang: languages.speechLang
			})
			.from(flashcards)
			.innerJoin(vocabularyItems, eq(flashcards.vocabularyId, vocabularyItems.id))
			.innerJoin(languages, eq(flashcards.languageId, languages.id))
			.where(and(...conditions))
			.orderBy(asc(flashcards.dueAt), asc(vocabularyItems.createdAt));

		return rows.map((row) => this.#mapJoined(row.card, row.vocab, row.languageSlug, row.speechLang));
	}

	async applyReview(
		flashcardId: string,
		update: FlashcardScheduleUpdate,
		logEntry: InsertReviewLogInput
	): Promise<FlashcardWithVocabRecord | undefined> {
		const conn = this.database.connection;
		conn.exec('BEGIN IMMEDIATE');
		try {
			await this.database.orm
				.update(flashcards)
				.set({
					state: update.state,
					dueAt: update.dueAt,
					stability: update.stability,
					difficulty: update.difficulty,
					elapsedDays: update.elapsedDays,
					scheduledDays: update.scheduledDays,
					learningSteps: update.learningSteps,
					reps: update.reps,
					lapses: update.lapses,
					lastReviewAt: update.lastReviewAt
				})
				.where(eq(flashcards.id, flashcardId));

			await this.database.orm.insert(reviewLogs).values(logEntry);
			conn.exec('COMMIT');
		} catch (error) {
			conn.exec('ROLLBACK');
			throw error;
		}
		return this.findByIdWithVocab(flashcardId);
	}

	async setSuspended(id: string, suspended: boolean): Promise<FlashcardWithVocabRecord | undefined> {
		const existing = await this.findByIdWithVocab(id);
		if (!existing) return undefined;
		await this.database.orm.update(flashcards).set({ suspended }).where(eq(flashcards.id, id));
		return this.findByIdWithVocab(id);
	}

	async listReviewLogs(flashcardId: string): Promise<ReviewLogRow[]> {
		return this.database.orm
			.select()
			.from(reviewLogs)
			.where(eq(reviewLogs.flashcardId, flashcardId))
			.orderBy(asc(reviewLogs.reviewedAt));
	}

	async countReviewedSince(sinceEpochMs: number, languageId?: string): Promise<number> {
		const conditions = [gte(reviewLogs.reviewedAt, sinceEpochMs)];
		if (languageId) {
			conditions.push(eq(flashcards.languageId, languageId));
		}
		const row = await this.database.orm
			.select({ count: sql<number>`count(*)` })
			.from(reviewLogs)
			.innerJoin(flashcards, eq(reviewLogs.flashcardId, flashcards.id))
			.where(and(...conditions))
			.get();
		return Number(row?.count ?? 0);
	}

	#mapJoined(
		card: FlashcardRow,
		vocab: typeof vocabularyItems.$inferSelect,
		languageSlug: string,
		speechLang: string
	): FlashcardWithVocabRecord {
		return {
			id: card.id,
			vocabularyId: card.vocabularyId,
			languageId: card.languageId,
			languageSlug,
			speechLang,
			cardType: card.cardType,
			state: clampState(card.state),
			dueAt: card.dueAt,
			stability: card.stability,
			difficulty: card.difficulty,
			elapsedDays: card.elapsedDays,
			scheduledDays: card.scheduledDays,
			learningSteps: card.learningSteps,
			reps: card.reps,
			lapses: card.lapses,
			lastReviewAt: card.lastReviewAt,
			suspended: card.suspended,
			itemType: vocab.itemType === 'idiom' ? 'idiom' : 'word',
			term: vocab.term,
			meaning: vocab.meaning,
			phonetic: vocab.phonetic,
			exampleSentence: vocab.exampleSentence,
			exampleTranslation: vocab.exampleTranslation,
			cefrLevel: vocab.cefrLevel,
			audioPath: vocab.audioPath,
			metadata: parseStringRecord(vocab.metadataJson),
			tags: parseStringArray(vocab.tagsJson)
		};
	}
}
