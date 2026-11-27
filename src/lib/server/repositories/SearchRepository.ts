import { and, desc, eq, isNull } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import { languages, vocabularyItems } from '$lib/server/db/schema';

export type FtsDocumentHit = {
	docId: string;
	languageSlug: string;
	docType: string;
	title: string;
	relativePath: string;
	level: string | null;
	snippet: string;
};

export type VocabSearchHit = {
	id: string;
	languageSlug: string;
	itemType: string;
	term: string;
	meaning: string;
	phonetic: string | null;
	exampleSentence: string | null;
	cefrLevel: string | null;
};

/**
 * Escapes arbitrary user input (including Arabic/Russian/Latin punctuation) into safe FTS5 prefix tokens.
 */
export function buildSafeFtsMatchQuery(rawQuery: string): string | null {
	const cleaned = rawQuery
		.replace(/["'*^(){}[\]:;!?.,/\\|<>~`@#$%&+=_-]+/g, ' ')
		.trim();
	if (!cleaned) return null;
	const tokens = cleaned
		.split(/\s+/)
		.filter((t) => t.length > 0)
		.slice(0, 8)
		.map((token) => `"${token.replaceAll('"', '')}"*`);
	return tokens.length > 0 ? tokens.join(' AND ') : null;
}

export class SearchRepository {
	constructor(private readonly database: DatabaseClient) {}

	searchVaultDocuments(query: string, options: { languageSlug?: string; limit?: number } = {}): FtsDocumentHit[] {
		const ftsQuery = buildSafeFtsMatchQuery(query);
		if (!ftsQuery) return [];
		const limit = options.limit ?? 15;

		const sqlText = options.languageSlug
			? `SELECT f.doc_id AS docId,
			          f.language_slug AS languageSlug,
			          COALESCE(d.doc_type, 'note') AS docType,
			          f.title AS title,
			          COALESCE(d.relative_path, '') AS relativePath,
			          d.level AS level,
			          snippet(vault_fts, 4, '', '', '…', 18) AS snippet
			     FROM vault_fts f
			     JOIN vault_documents d ON d.id = f.doc_id
			    WHERE vault_fts MATCH ? AND f.language_slug = ?
			    ORDER BY bm25(vault_fts)
			    LIMIT ?`
			: `SELECT f.doc_id AS docId,
			          f.language_slug AS languageSlug,
			          COALESCE(d.doc_type, 'note') AS docType,
			          f.title AS title,
			          COALESCE(d.relative_path, '') AS relativePath,
			          d.level AS level,
			          snippet(vault_fts, 4, '', '', '…', 18) AS snippet
			     FROM vault_fts f
			     JOIN vault_documents d ON d.id = f.doc_id
			    WHERE vault_fts MATCH ?
			    ORDER BY bm25(vault_fts)
			    LIMIT ?`;

		const stmt = this.database.connection.prepare(sqlText);
		const rows = (
			options.languageSlug ? stmt.all(ftsQuery, options.languageSlug, limit) : stmt.all(ftsQuery, limit)
		) as Array<{
			docId: string;
			languageSlug: string;
			docType: string;
			title: string;
			relativePath: string;
			level: string | null;
			snippet: string | null;
		}>;

		return rows.map((row) => ({
			docId: String(row.docId),
			languageSlug: String(row.languageSlug),
			docType: String(row.docType),
			title: String(row.title),
			relativePath: String(row.relativePath),
			level: row.level ? String(row.level) : null,
			snippet: row.snippet ? String(row.snippet).replace(/\s+/g, ' ').trim() : ''
		}));
	}

	async searchVocabulary(
		query: string,
		options: { languageSlug?: string; limit?: number } = {}
	): Promise<VocabSearchHit[]> {
		const needle = query.trim().toLowerCase();
		if (!needle) return [];
		const limit = options.limit ?? 15;

		const conditions = [isNull(vocabularyItems.deletedAt)];
		if (options.languageSlug) {
			conditions.push(eq(languages.slug, options.languageSlug));
		}

		// Drizzle query + Unicode-safe JS lowercase matching (SQLite LIKE is ASCII-only for Cyrillic/Arabic case folding)
		const rows = await this.database.orm
			.select({
				id: vocabularyItems.id,
				languageSlug: languages.slug,
				itemType: vocabularyItems.itemType,
				term: vocabularyItems.term,
				meaning: vocabularyItems.meaning,
				phonetic: vocabularyItems.phonetic,
				exampleSentence: vocabularyItems.exampleSentence,
				cefrLevel: vocabularyItems.cefrLevel,
				tagsJson: vocabularyItems.tagsJson,
				notes: vocabularyItems.notes
			})
			.from(vocabularyItems)
			.innerJoin(languages, eq(vocabularyItems.languageId, languages.id))
			.where(and(...conditions))
			.orderBy(desc(vocabularyItems.updatedAt));

		const matched: VocabSearchHit[] = [];
		for (const row of rows) {
			const haystacks = [
				row.term,
				row.meaning,
				row.phonetic ?? '',
				row.exampleSentence ?? '',
				row.tagsJson,
				row.notes ?? ''
			];
			if (haystacks.some((value) => value.toLowerCase().includes(needle))) {
				matched.push({
					id: row.id,
					languageSlug: row.languageSlug,
					itemType: row.itemType,
					term: row.term,
					meaning: row.meaning,
					phonetic: row.phonetic,
					exampleSentence: row.exampleSentence,
					cefrLevel: row.cefrLevel
				});
				if (matched.length >= limit) break;
			}
		}

		return matched;
	}
}
