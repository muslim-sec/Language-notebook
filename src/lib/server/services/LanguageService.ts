import { randomUUID } from 'node:crypto';
import type { Language } from '$lib/shared/contracts';
import type { LanguageInput } from '$lib/shared/schemas';
import { LanguageRepository } from '$lib/server/repositories/LanguageRepository';

export class LanguageService {
	constructor(private readonly languages: LanguageRepository) {}

	async list(): Promise<Language[]> {
		return this.languages.list();
	}

	async findBySlug(slug: string): Promise<Language | undefined> {
		return this.languages.findBySlug(slug);
	}

	async create(input: LanguageInput): Promise<Language> {
		if (await this.languages.findBySlug(input.slug)) {
			throw new LanguageAlreadyExistsError(input.slug);
		}
		return this.languages.insert({
			id: randomUUID(),
			slug: input.slug,
			name: input.name,
			nativeName: input.nativeName,
			flagCode: input.flagCode,
			coverImageUrl: input.coverImageUrl ?? null,
			cefrLevel: input.cefrLevel,
			dictionaryUrl: input.dictionaryUrl ?? null,
			speechLang: input.speechLang,
			vocabSchemaJson: input.vocabSchemaJson,
			isArchived: false
		});
	}
}

export class LanguageAlreadyExistsError extends Error {
	constructor(slug: string) {
		super(`A language with the slug "${slug}" already exists.`);
	}
}
