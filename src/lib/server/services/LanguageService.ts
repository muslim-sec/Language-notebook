import { randomUUID } from 'node:crypto';
import type { Language, LanguageWithStats } from '$lib/shared/contracts';
import type { LanguageInput, LanguageUpdateInput } from '$lib/shared/schemas';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';

export interface LanguageFolderProvisioner {
	provisionLanguageFolders(languageName: string): Promise<void>;
	provisionStarterGrammarLessons?(language: Pick<Language, 'slug' | 'name' | 'nativeName'>): Promise<void>;
}

export class LanguageService {
	constructor(
		private readonly languages: LanguageRepository,
		private readonly folderProvisioner?: LanguageFolderProvisioner
	) {}

	async list(options: { includeArchived?: boolean } = {}): Promise<Language[]> {
		return this.languages.list(options);
	}

	async listWithStats(options: { includeArchived?: boolean } = {}): Promise<LanguageWithStats[]> {
		return this.languages.listWithStats(options);
	}

	async findBySlug(slug: string): Promise<Language | undefined> {
		return this.languages.findBySlug(slug);
	}

	async create(input: LanguageInput, options: { skipStarterLessons?: boolean } = {}): Promise<Language> {
		if (await this.languages.findBySlug(input.slug)) {
			throw new LanguageAlreadyExistsError(input.slug);
		}
		const created = await this.languages.insert({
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
		await this.folderProvisioner?.provisionLanguageFolders(created.name);
		if (!options.skipStarterLessons) {
			await this.folderProvisioner?.provisionStarterGrammarLessons?.(created);
		}
		return created;
	}

	async update(slug: string, patch: LanguageUpdateInput): Promise<Language> {
		const updated = await this.languages.updateBySlug(slug, patch);
		if (!updated) throw new LanguageDoesNotExistError(slug);
		return updated;
	}

	async delete(slug: string): Promise<void> {
		const removed = await this.languages.deleteBySlug(slug);
		if (!removed) throw new LanguageDoesNotExistError(slug);
	}
}

export class LanguageAlreadyExistsError extends Error {
	constructor(slug: string) {
		super(`A language with the slug "${slug}" already exists.`);
	}
}

export class LanguageDoesNotExistError extends Error {
	constructor(slug: string) {
		super(`Language "${slug}" was not found.`);
	}
}
