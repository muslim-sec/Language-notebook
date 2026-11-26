import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { DatabaseClient } from '$lib/server/db/client';
import {
	classifications,
	flashcards,
	vocabularyItems,
	type ClassificationRow,
	type VocabularyItemRow
} from '$lib/server/db/schema';
import type { AccentColor, Classification, VocabularyItem, VocabularyItemType } from '$lib/shared/contracts';
import { accentColorSchema } from '$lib/shared/schemas';

function safeJsonRecord(raw: string): Record<string, string> {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		const out: Record<string, string> = {};
		for (const [k, v] of Object.entries(parsed)) {
			if (typeof v === 'string') out[k] = v;
		}
		return out;
	} catch {
		return {};
	}
}

function safeJsonTags(raw: string): string[] {
	try {
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
	} catch {
		return [];
	}
}

function toClassification(row: ClassificationRow): Classification {
	const color = accentColorSchema.safeParse(row.colorToken);
	return {
		id: row.id,
		languageId: row.languageId,
		name: row.name,
		colorToken: color.success ? (color.data as AccentColor) : 'sage'
	};
}

function toVocabularyItem(row: VocabularyItemRow): VocabularyItem {
	return {
		id: row.id,
		languageId: row.languageId,
		classificationId: row.classificationId,
		itemType: row.itemType === 'idiom' ? 'idiom' : 'word',
		term: row.term,
		meaning: row.meaning,
		phonetic: row.phonetic,
		exampleSentence: row.exampleSentence,
		exampleTranslation: row.exampleTranslation,
		cefrLevel: row.cefrLevel,
		partOfSpeech: row.partOfSpeech,
		audioPath: row.audioPath,
		sourceDocumentId: row.sourceDocumentId,
		sourceExcerpt: row.sourceExcerpt,
		metadata: safeJsonRecord(row.metadataJson),
		tags: safeJsonTags(row.tagsJson),
		notes: row.notes,
		isFavorite: row.isFavorite,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt
	};
}

export class VocabularyRepository {
	constructor(private readonly database: DatabaseClient) {}

	async listClassifications(languageId: string): Promise<Classification[]> {
		const rows = await this.database.orm
			.select()
			.from(classifications)
			.where(eq(classifications.languageId, languageId))
			.orderBy(asc(classifications.name));
		return rows.map(toClassification);
	}

	async findClassificationByName(languageId: string, name: string): Promise<Classification | undefined> {
		const rows = await this.listClassifications(languageId);
		const target = name.trim().toLowerCase();
		return rows.find((item) => item.name.toLowerCase() === target);
	}

	async createClassification(languageId: string, name: string, colorToken: AccentColor): Promise<Classification> {
		const existing = await this.findClassificationByName(languageId, name);
		if (existing) return existing;
		const id = randomUUID();
		const now = Date.now();
		await this.database.orm.insert(classifications).values({
			id,
			languageId,
			name: name.trim(),
			colorToken,
			createdAt: now,
			updatedAt: now
		});
		return { id, languageId, name: name.trim(), colorToken };
	}

	async deleteClassification(id: string): Promise<boolean> {
		const existing = await this.database.orm
			.select({ id: classifications.id })
			.from(classifications)
			.where(eq(classifications.id, id))
			.get();
		if (!existing) return false;
		await this.database.orm.delete(classifications).where(eq(classifications.id, id));
		return true;
	}

	async listItems(
		languageId: string,
		filters: { itemType?: VocabularyItemType; classificationId?: string; cefrLevel?: string; tag?: string; search?: string } = {}
	): Promise<VocabularyItem[]> {
		const conditions = [eq(vocabularyItems.languageId, languageId), isNull(vocabularyItems.deletedAt)];
		if (filters.itemType) conditions.push(eq(vocabularyItems.itemType, filters.itemType));
		if (filters.classificationId) conditions.push(eq(vocabularyItems.classificationId, filters.classificationId));
		if (filters.cefrLevel) conditions.push(eq(vocabularyItems.cefrLevel, filters.cefrLevel));

		const rows = await this.database.orm
			.select()
			.from(vocabularyItems)
			.where(and(...conditions))
			.orderBy(desc(vocabularyItems.isFavorite), desc(vocabularyItems.updatedAt));

		let items = rows.map(toVocabularyItem);
		if (filters.tag) {
			items = items.filter((item) => item.tags.includes(filters.tag!));
		}
		if (filters.search?.trim()) {
			const q = filters.search.trim().toLowerCase();
			items = items.filter(
				(item) =>
					item.term.toLowerCase().includes(q) ||
					item.meaning.toLowerCase().includes(q) ||
					(item.phonetic?.toLowerCase().includes(q) ?? false) ||
					(item.exampleSentence?.toLowerCase().includes(q) ?? false)
			);
		}
		return items;
	}

	async findById(id: string): Promise<VocabularyItem | undefined> {
		const row = await this.database.orm
			.select()
			.from(vocabularyItems)
			.where(and(eq(vocabularyItems.id, id), isNull(vocabularyItems.deletedAt)))
			.get();
		return row ? toVocabularyItem(row) : undefined;
	}

	async findByIds(ids: string[]): Promise<VocabularyItem[]> {
		if (!ids.length) return [];
		const rows = await this.database.orm
			.select()
			.from(vocabularyItems)
			.where(and(inArray(vocabularyItems.id, ids), isNull(vocabularyItems.deletedAt)));
		return rows.map(toVocabularyItem);
	}

	async insertItem(item: VocabularyItem): Promise<VocabularyItem> {
		await this.database.orm.insert(vocabularyItems).values({
			id: item.id,
			languageId: item.languageId,
			classificationId: item.classificationId,
			itemType: item.itemType,
			term: item.term,
			meaning: item.meaning,
			phonetic: item.phonetic,
			exampleSentence: item.exampleSentence,
			exampleTranslation: item.exampleTranslation,
			cefrLevel: item.cefrLevel,
			partOfSpeech: item.partOfSpeech,
			audioPath: item.audioPath,
			sourceDocumentId: item.sourceDocumentId,
			sourceExcerpt: item.sourceExcerpt,
			metadataJson: JSON.stringify(item.metadata),
			tagsJson: JSON.stringify(item.tags),
			notes: item.notes,
			isFavorite: item.isFavorite,
			deletedAt: null,
			createdAt: item.createdAt,
			updatedAt: item.updatedAt
		});
		return item;
	}

	async updateItem(
		id: string,
		patch: Partial<Omit<VocabularyItem, 'id' | 'languageId' | 'createdAt'>>
	): Promise<VocabularyItem | undefined> {
		const existing = await this.findById(id);
		if (!existing) return undefined;
		const updatedAt = Date.now();
		await this.database.orm
			.update(vocabularyItems)
			.set({
				...(patch.classificationId !== undefined ? { classificationId: patch.classificationId } : {}),
				...(patch.itemType !== undefined ? { itemType: patch.itemType } : {}),
				...(patch.term !== undefined ? { term: patch.term } : {}),
				...(patch.meaning !== undefined ? { meaning: patch.meaning } : {}),
				...(patch.phonetic !== undefined ? { phonetic: patch.phonetic } : {}),
				...(patch.exampleSentence !== undefined ? { exampleSentence: patch.exampleSentence } : {}),
				...(patch.exampleTranslation !== undefined ? { exampleTranslation: patch.exampleTranslation } : {}),
				...(patch.cefrLevel !== undefined ? { cefrLevel: patch.cefrLevel } : {}),
				...(patch.partOfSpeech !== undefined ? { partOfSpeech: patch.partOfSpeech } : {}),
				...(patch.audioPath !== undefined ? { audioPath: patch.audioPath } : {}),
				...(patch.metadata !== undefined ? { metadataJson: JSON.stringify(patch.metadata) } : {}),
				...(patch.tags !== undefined ? { tagsJson: JSON.stringify(patch.tags) } : {}),
				...(patch.notes !== undefined ? { notes: patch.notes } : {}),
				...(patch.isFavorite !== undefined ? { isFavorite: patch.isFavorite } : {}),
				updatedAt
			})
			.where(eq(vocabularyItems.id, id));
		return this.findById(id);
	}

	async softDeleteItem(id: string): Promise<boolean> {
		const existing = await this.findById(id);
		if (!existing) return false;
		const now = Date.now();
		await this.database.orm
			.update(vocabularyItems)
			.set({ deletedAt: now, updatedAt: now })
			.where(eq(vocabularyItems.id, id));
		return true;
	}

	async ensureDefaultFlashcard(vocabularyId: string, languageId: string): Promise<void> {
		const existing = await this.database.orm
			.select({ id: flashcards.id })
			.from(flashcards)
			.where(and(eq(flashcards.vocabularyId, vocabularyId), eq(flashcards.cardType, 'recognition')))
			.get();
		if (existing) return;

		await this.database.orm.insert(flashcards).values({
			id: randomUUID(),
			vocabularyId,
			languageId,
			cardType: 'recognition',
			state: 0,
			dueAt: Date.now(),
			stability: 0,
			difficulty: 0,
			elapsedDays: 0,
			scheduledDays: 0,
			learningSteps: 0,
			reps: 0,
			lapses: 0,
			lastReviewAt: null,
			suspended: false
		});
	}
}
