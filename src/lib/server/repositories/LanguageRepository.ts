import type { DatabaseClient } from '$lib/server/db/client';
import type { Language } from '$lib/shared/contracts';

type LanguageRow = {
	id: string;
	slug: string;
	name: string;
	native_name: string;
	cefr_level: string;
	speech_lang: string;
	is_archived: number;
};

function toLanguage(row: LanguageRow): Language {
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		nativeName: row.native_name,
		cefrLevel: row.cefr_level,
		speechLang: row.speech_lang,
		isArchived: Boolean(row.is_archived)
	};
}

export class LanguageRepository {
	constructor(private readonly database: DatabaseClient) {}

	list(): Language[] {
		return (this.database.connection.prepare(
			'SELECT id, slug, name, native_name, cefr_level, speech_lang, is_archived FROM languages WHERE is_archived = 0 ORDER BY name COLLATE NOCASE'
		).all() as LanguageRow[]).map(toLanguage);
	}

	findBySlug(slug: string): Language | undefined {
		const row = this.database.connection.prepare(
			'SELECT id, slug, name, native_name, cefr_level, speech_lang, is_archived FROM languages WHERE slug = ?'
		).get(slug) as LanguageRow | undefined;
		return row ? toLanguage(row) : undefined;
	}

	insert(language: Language): Language {
		const now = Date.now();
		this.database.connection.prepare(
			`INSERT INTO languages (id, slug, name, native_name, cefr_level, speech_lang, is_archived, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		).run(language.id, language.slug, language.name, language.nativeName, language.cefrLevel, language.speechLang, 0, now, now);
		return language;
	}
}
