import { asc, desc, eq, isNull } from 'drizzle-orm';
import type { DatabaseClient } from '$lib/server/db/client';
import { resources, stickyNotes, type ResourceRow, type StickyNoteRow } from '$lib/server/db/schema';
import type { AccentColor, LanguageResource, ResourceCategory, StickyNote } from '$lib/shared/contracts';
import { accentColorSchema, resourceCategorySchema } from '$lib/shared/schemas';
import { parseStringArray } from './jsonHelpers';

function toResource(row: ResourceRow): LanguageResource {
	const parsedCat = resourceCategorySchema.safeParse(row.category);
	return {
		id: row.id,
		languageId: row.languageId,
		category: (parsedCat.success ? parsedCat.data : 'tools') as ResourceCategory,
		title: row.title,
		url: row.url,
		tags: parseStringArray(row.tagsJson),
		notes: row.notes,
		createdAt: row.createdAt
	};
}

function toStickyNote(row: StickyNoteRow): StickyNote {
	const parsedColor = accentColorSchema.safeParse(row.colorToken);
	return {
		id: row.id,
		languageId: row.languageId,
		title: row.title,
		body: row.body,
		colorToken: (parsedColor.success ? parsedColor.data : 'sage') as AccentColor,
		sortOrder: row.sortOrder,
		isPinned: row.isPinned,
		updatedAt: row.updatedAt
	};
}

export class ResourceRepository {
	constructor(private readonly database: DatabaseClient) {}

	async listResources(languageId: string): Promise<LanguageResource[]> {
		const rows = await this.database.orm
			.select()
			.from(resources)
			.where(eq(resources.languageId, languageId))
			.orderBy(desc(resources.createdAt));
		return rows.map(toResource);
	}

	async findResourceById(id: string): Promise<LanguageResource | undefined> {
		const row = await this.database.orm.select().from(resources).where(eq(resources.id, id)).get();
		return row ? toResource(row) : undefined;
	}

	async insertResource(input: {
		id: string;
		languageId: string;
		category: ResourceCategory;
		title: string;
		url: string;
		tags: string[];
		notes: string | null;
		createdAt: number;
	}): Promise<LanguageResource> {
		await this.database.orm.insert(resources).values({
			id: input.id,
			languageId: input.languageId,
			category: input.category,
			title: input.title,
			url: input.url,
			tagsJson: JSON.stringify(input.tags),
			notes: input.notes,
			createdAt: input.createdAt
		});
		return (await this.findResourceById(input.id))!;
	}

	async updateResource(
		id: string,
		patch: Partial<{ category: ResourceCategory; title: string; url: string; tags: string[]; notes: string | null }>
	): Promise<LanguageResource | undefined> {
		const existing = await this.findResourceById(id);
		if (!existing) return undefined;
		await this.database.orm
			.update(resources)
			.set({
				...(patch.category !== undefined ? { category: patch.category } : {}),
				...(patch.title !== undefined ? { title: patch.title } : {}),
				...(patch.url !== undefined ? { url: patch.url } : {}),
				...(patch.tags !== undefined ? { tagsJson: JSON.stringify(patch.tags) } : {}),
				...(patch.notes !== undefined ? { notes: patch.notes } : {})
			})
			.where(eq(resources.id, id));
		return this.findResourceById(id);
	}

	async deleteResource(id: string): Promise<boolean> {
		const existing = await this.findResourceById(id);
		if (!existing) return false;
		await this.database.orm.delete(resources).where(eq(resources.id, id));
		return true;
	}

	async listStickyNotes(languageId: string | null): Promise<StickyNote[]> {
		const rows = await this.database.orm
			.select()
			.from(stickyNotes)
			.where(languageId ? eq(stickyNotes.languageId, languageId) : isNull(stickyNotes.languageId))
			.orderBy(desc(stickyNotes.isPinned), asc(stickyNotes.sortOrder), desc(stickyNotes.updatedAt));
		return rows.map(toStickyNote);
	}

	async findStickyNoteById(id: string): Promise<StickyNote | undefined> {
		const row = await this.database.orm.select().from(stickyNotes).where(eq(stickyNotes.id, id)).get();
		return row ? toStickyNote(row) : undefined;
	}

	async insertStickyNote(input: {
		id: string;
		languageId: string | null;
		title: string;
		body: string;
		colorToken: AccentColor;
		sortOrder: number;
		isPinned: boolean;
		updatedAt: number;
	}): Promise<StickyNote> {
		await this.database.orm.insert(stickyNotes).values(input);
		return (await this.findStickyNoteById(input.id))!;
	}

	async updateStickyNote(
		id: string,
		patch: Partial<{ title: string; body: string; colorToken: AccentColor; sortOrder: number; isPinned: boolean }>
	): Promise<StickyNote | undefined> {
		const existing = await this.findStickyNoteById(id);
		if (!existing) return undefined;
		await this.database.orm
			.update(stickyNotes)
			.set({
				...(patch.title !== undefined ? { title: patch.title } : {}),
				...(patch.body !== undefined ? { body: patch.body } : {}),
				...(patch.colorToken !== undefined ? { colorToken: patch.colorToken } : {}),
				...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
				...(patch.isPinned !== undefined ? { isPinned: patch.isPinned } : {}),
				updatedAt: Date.now()
			})
			.where(eq(stickyNotes.id, id));
		return this.findStickyNoteById(id);
	}

	async deleteStickyNote(id: string): Promise<boolean> {
		const existing = await this.findStickyNoteById(id);
		if (!existing) return false;
		await this.database.orm.delete(stickyNotes).where(eq(stickyNotes.id, id));
		return true;
	}
}
