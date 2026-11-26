import { randomUUID } from 'node:crypto';
import type { Language } from '$lib/shared/contracts';
import type { LanguageInput } from '$lib/shared/schemas';
import { LanguageRepository } from '$lib/server/repositories/LanguageRepository';

export class LanguageService {
	constructor(private readonly languages: LanguageRepository) {}

	list(): Language[] {
		return this.languages.list();
	}

	create(input: LanguageInput): Language {
		if (this.languages.findBySlug(input.slug)) {
			throw new LanguageAlreadyExistsError(input.slug);
		}
		return this.languages.insert({ id: randomUUID(), ...input, isArchived: false });
	}
}

export class LanguageAlreadyExistsError extends Error {
	constructor(slug: string) {
		super(`A language with the slug “${slug}” already exists.`);
	}
}
