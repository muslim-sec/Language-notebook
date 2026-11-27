import type { SearchResultItem } from '$lib/shared/contracts';
import type { SearchQueryInput } from '$lib/shared/schemas';
import type { SearchRepository } from '$lib/server/repositories/SearchRepository';

export class SearchService {
	constructor(private readonly searchRepo: SearchRepository) {}

	async search(input: SearchQueryInput): Promise<SearchResultItem[]> {
		const results: SearchResultItem[] = [];
		const perBucketLimit = input.scope === 'all' ? Math.ceil(input.limit / 2) : input.limit;

		if (input.scope === 'all' || input.scope === 'docs') {
			const docs = this.searchRepo.searchVaultDocuments(input.q, {
				languageSlug: input.language,
				limit: perBucketLimit
			});
			for (const doc of docs) {
				const section = doc.docType === 'grammar' ? 'grammar' : 'notes';
				const href =
					doc.languageSlug && doc.languageSlug !== 'global'
						? `/languages/${encodeURIComponent(doc.languageSlug)}/${section}?doc=${encodeURIComponent(doc.docId)}`
						: '/';
				results.push({
					kind: 'document',
					id: doc.docId,
					languageSlug: doc.languageSlug,
					title: doc.title,
					subtitle: doc.relativePath,
					snippet: doc.snippet,
					href,
					badge: doc.level ? `${doc.docType} · ${doc.level}` : doc.docType
				});
			}
		}

		if (input.scope === 'all' || input.scope === 'vocab') {
			const vocabHits = await this.searchRepo.searchVocabulary(input.q, {
				languageSlug: input.language,
				limit: perBucketLimit
			});
			for (const item of vocabHits) {
				const section = item.itemType === 'idiom' ? 'idioms' : 'vocabulary';
				results.push({
					kind: 'vocabulary',
					id: item.id,
					languageSlug: item.languageSlug,
					title: item.term,
					subtitle: item.phonetic ? `${item.meaning} · ${item.phonetic}` : item.meaning,
					snippet: item.exampleSentence ?? '',
					href: `/languages/${encodeURIComponent(item.languageSlug)}/${section}?q=${encodeURIComponent(item.term)}`,
					badge: item.cefrLevel ? `${item.itemType} · ${item.cefrLevel}` : item.itemType
				});
			}
		}

		return results.slice(0, input.limit);
	}
}
