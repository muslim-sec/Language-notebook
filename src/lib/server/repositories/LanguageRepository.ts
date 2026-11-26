import { and, asc, eq, isNull, lte, sql } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import { flashcards, languages, vaultDocuments, vocabularyItems, type LanguageTableRow } from '$lib/server/db/schema';
import type { Language, LanguageWithStats } from '$lib/shared/contracts';
import type { LanguageUpdateInput } from '$lib/shared/schemas';

function toLanguage(row: LanguageTableRow): Language {
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		nativeName: row.nativeName,
		flagCode: row.flagCode,
		coverImageUrl: row.coverImageUrl,
		cefrLevel: row.cefrLevel,
		dictionaryUrl: row.dictionaryUrl,
		speechLang: row.speechLang,
		vocabSchemaJson: row.vocabSchemaJson,
		isArchived: row.isArchived
	};
}

export class LanguageRepository {
	constructor(private readonly database: DatabaseClient) {}

	async list(options: { includeArchived?: boolean } = {}): Promise<Language[]> {
		const query = this.database.orm.select().from(languages);
		const rows = options.includeArchived
			? await query.orderBy(asc(languages.isArchived), asc(languages.name))
			: await query.where(eq(languages.isArchived, false)).orderBy(asc(languages.name));
		return rows.map(toLanguage);
	}

	async listWithStats(options: { includeArchived?: boolean } = {}): Promise<LanguageWithStats[]> {
		const list = await this.list(options);
		if (!list.length) return [];

		const now = Date.now();
		const [docCounts, vocabCounts, dueCounts] = await Promise.all([
			this.database.orm
				.select({
					languageId: vaultDocuments.languageId,
					docType: vaultDocuments.docType,
					count: sql<number>`count(*)`
				})
				.from(vaultDocuments)
				.groupBy(vaultDocuments.languageId, vaultDocuments.docType),
			this.database.orm
				.select({
					languageId: vocabularyItems.languageId,
					count: sql<number>`count(*)`
				})
				.from(vocabularyItems)
				.where(isNull(vocabularyItems.deletedAt))
				.groupBy(vocabularyItems.languageId),
			this.database.orm
				.select({
					languageId: flashcards.languageId,
					count: sql<number>`count(*)`
				})
				.from(flashcards)
				.where(and(eq(flashcards.suspended, false), lte(flashcards.dueAt, now)))
				.groupBy(flashcards.languageId)
		]);

		const grammarByLang = new Map<string, number>();
		const notesByLang = new Map<string, number>();
		for (const row of docCounts) {
			if (!row.languageId) continue;
			const count = Number(row.count);
			if (row.docType === 'grammar') {
				grammarByLang.set(row.languageId, (grammarByLang.get(row.languageId) ?? 0) + count);
			} else {
				notesByLang.set(row.languageId, (notesByLang.get(row.languageId) ?? 0) + count);
			}
		}

		const vocabByLang = new Map(vocabCounts.map((row) => [row.languageId, Number(row.count)]));
		const dueByLang = new Map(dueCounts.map((row) => [row.languageId, Number(row.count)]));

		return list.map((language) => ({
			...language,
			grammarCount: grammarByLang.get(language.id) ?? 0,
			noteCount: notesByLang.get(language.id) ?? 0,
			vocabCount: vocabByLang.get(language.id) ?? 0,
			dueCount: dueByLang.get(language.id) ?? 0
		}));
	}

	async findBySlug(slug: string): Promise<Language | undefined> {
		const row = await this.database.orm.select().from(languages).where(eq(languages.slug, slug)).get();
		return row ? toLanguage(row) : undefined;
	}

	async findById(id: string): Promise<Language | undefined> {
		const row = await this.database.orm.select().from(languages).where(eq(languages.id, id)).get();
		return row ? toLanguage(row) : undefined;
	}

	async insert(language: Language): Promise<Language> {
		const now = Date.now();
		await this.database.orm.insert(languages).values({
			id: language.id,
			slug: language.slug,
			name: language.name,
			nativeName: language.nativeName,
			flagCode: language.flagCode,
			coverImageUrl: language.coverImageUrl,
			cefrLevel: language.cefrLevel,
			dictionaryUrl: language.dictionaryUrl,
			speechLang: language.speechLang,
			vocabSchemaJson: language.vocabSchemaJson,
			isArchived: language.isArchived,
			createdAt: now,
			updatedAt: now
		});
		return language;
	}

	async updateBySlug(slug: string, patch: LanguageUpdateInput): Promise<Language | undefined> {
		const existing = await this.findBySlug(slug);
		if (!existing) return undefined;

		const updatedAt = Date.now();
		await this.database.orm
			.update(languages)
			.set({
				...(patch.name !== undefined ? { name: patch.name } : {}),
				...(patch.nativeName !== undefined ? { nativeName: patch.nativeName } : {}),
				...(patch.flagCode !== undefined ? { flagCode: patch.flagCode } : {}),
				...(patch.coverImageUrl !== undefined ? { coverImageUrl: patch.coverImageUrl } : {}),
				...(patch.cefrLevel !== undefined ? { cefrLevel: patch.cefrLevel } : {}),
				...(patch.dictionaryUrl !== undefined ? { dictionaryUrl: patch.dictionaryUrl } : {}),
				...(patch.speechLang !== undefined ? { speechLang: patch.speechLang } : {}),
				...(patch.vocabSchemaJson !== undefined ? { vocabSchemaJson: patch.vocabSchemaJson } : {}),
				...(patch.isArchived !== undefined ? { isArchived: patch.isArchived } : {}),
				updatedAt
			})
			.where(eq(languages.id, existing.id));

		return this.findById(existing.id);
	}

	async deleteBySlug(slug: string): Promise<boolean> {
		const existing = await this.findBySlug(slug);
		if (!existing) return false;
		await this.database.orm.delete(languages).where(eq(languages.id, existing.id));
		return true;
	}
}
