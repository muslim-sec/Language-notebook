import { randomUUID } from 'node:crypto';
import type { LanguageResource, StickyNote } from '$lib/shared/contracts';
import type {
	ResourceCreateInput,
	ResourceUpdateInput,
	StickyNoteCreateInput,
	StickyNoteUpdateInput
} from '$lib/shared/schemas';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import type { ResourceRepository } from '$lib/server/repositories/ResourceRepository';

export class ResourceNotFoundError extends Error {
	constructor(entity: string, id: string) {
		super(`${entity} "${id}" was not found.`);
	}
}

export class ResourceService {
	constructor(
		private readonly resourceRepo: ResourceRepository,
		private readonly languages: LanguageRepository
	) {}

	async listResources(languageSlug: string): Promise<LanguageResource[]> {
		const lang = await this.languages.findBySlug(languageSlug);
		if (!lang) return [];
		return this.resourceRepo.listResources(lang.id);
	}

	async createResource(input: ResourceCreateInput): Promise<LanguageResource> {
		const lang = await this.languages.findBySlug(input.languageSlug);
		if (!lang) throw new ResourceNotFoundError('Language', input.languageSlug);
		return this.resourceRepo.insertResource({
			id: randomUUID(),
			languageId: lang.id,
			category: input.category,
			title: input.title,
			url: input.url,
			tags: input.tags,
			notes: input.notes ?? null,
			createdAt: Date.now()
		});
	}

	async updateResource(id: string, patch: ResourceUpdateInput): Promise<LanguageResource> {
		const updated = await this.resourceRepo.updateResource(id, patch);
		if (!updated) throw new ResourceNotFoundError('Resource', id);
		return updated;
	}

	async deleteResource(id: string): Promise<void> {
		const ok = await this.resourceRepo.deleteResource(id);
		if (!ok) throw new ResourceNotFoundError('Resource', id);
	}

	async listStickyNotes(languageSlug?: string | null): Promise<StickyNote[]> {
		if (!languageSlug) return this.resourceRepo.listStickyNotes(null);
		const lang = await this.languages.findBySlug(languageSlug);
		if (!lang) return [];
		return this.resourceRepo.listStickyNotes(lang.id);
	}

	async createStickyNote(input: StickyNoteCreateInput): Promise<StickyNote> {
		let languageId: string | null = null;
		if (input.languageSlug) {
			const lang = await this.languages.findBySlug(input.languageSlug);
			if (!lang) throw new ResourceNotFoundError('Language', input.languageSlug);
			languageId = lang.id;
		}
		return this.resourceRepo.insertStickyNote({
			id: randomUUID(),
			languageId,
			title: input.title,
			body: input.body,
			colorToken: input.colorToken,
			sortOrder: 0,
			isPinned: input.isPinned,
			updatedAt: Date.now()
		});
	}

	async updateStickyNote(id: string, patch: StickyNoteUpdateInput): Promise<StickyNote> {
		const updated = await this.resourceRepo.updateStickyNote(id, patch);
		if (!updated) throw new ResourceNotFoundError('Sticky note', id);
		return updated;
	}

	async deleteStickyNote(id: string): Promise<void> {
		const ok = await this.resourceRepo.deleteStickyNote(id);
		if (!ok) throw new ResourceNotFoundError('Sticky note', id);
	}
}
