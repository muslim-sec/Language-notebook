import { asc, eq } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import { languages, type LanguageTableRow } from '$lib/server/db/schema';
import type { Language } from '$lib/shared/contracts';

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

	async list(): Promise<Language[]> {
		const rows = await this.database.orm
			.select()
			.from(languages)
			.where(eq(languages.isArchived, false))
			.orderBy(asc(languages.name));
		return rows.map(toLanguage);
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
}
