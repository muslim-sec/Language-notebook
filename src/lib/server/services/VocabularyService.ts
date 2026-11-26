import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type {
	Classification,
	VocabImportPreviewItem,
	VocabImportResolutionAction,
	VocabularyItem,
	VocabularyItemType
} from '$lib/shared/contracts';
import type {
	ClassificationCreateInput,
	VocabImportRequestInput,
	VocabularyCreateInput,
	VocabularyUpdateInput
} from '$lib/shared/schemas';
import {
	exportVocabularyCsv,
	exportVocabularyMarkdown,
	parseVocabularyCsv,
	parseVocabularyMarkdown
} from '$lib/shared/vocabExchange';
import type { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import type { VocabularyRepository } from '$lib/server/repositories/VocabularyRepository';
import type { ObsidianVaultAdapter } from '$lib/server/storage/ObsidianVaultAdapter';
import { VaultNotAccessibleError } from '$lib/server/storage/VaultPathGuard';

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a']);
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export class VocabularyNotFoundError extends Error {
	constructor(id: string) {
		super(`Vocabulary item "${id}" was not found.`);
	}
}

export class AudioUploadError extends Error {
	constructor(message: string) {
		super(message);
	}
}

function isSameContent(existing: VocabularyItem, candidate: {
	term: string;
	meaning: string;
	phonetic?: string | null;
	exampleSentence?: string | null;
	exampleTranslation?: string | null;
	cefrLevel?: string | null;
	metadata: Record<string, string>;
}): boolean {
	return (
		existing.term === candidate.term &&
		existing.meaning === candidate.meaning &&
		(existing.phonetic ?? '') === (candidate.phonetic ?? '') &&
		(existing.exampleSentence ?? '') === (candidate.exampleSentence ?? '') &&
		(existing.exampleTranslation ?? '') === (candidate.exampleTranslation ?? '') &&
		(existing.cefrLevel ?? '') === (candidate.cefrLevel ?? '') &&
		JSON.stringify(existing.metadata) === JSON.stringify(candidate.metadata)
	);
}

/** Manages structured Vocabulary, Idioms, Classifications, Audio attachments, and conflict-aware Import/Export. */
export class VocabularyService {
	constructor(
		private readonly vocabulary: VocabularyRepository,
		private readonly languages: LanguageRepository,
		private readonly vaultAdapter: ObsidianVaultAdapter
	) {}

	async listForLanguage(
		languageSlug: string,
		filters: { itemType?: VocabularyItemType; classificationId?: string; cefrLevel?: string; tag?: string; search?: string } = {}
	): Promise<{ items: VocabularyItem[]; classifications: Classification[] }> {
		const language = await this.languages.findBySlug(languageSlug);
		if (!language) return { items: [], classifications: [] };

		const [items, classifications] = await Promise.all([
			this.vocabulary.listItems(language.id, filters),
			this.vocabulary.listClassifications(language.id)
		]);
		return { items, classifications };
	}

	async createClassification(input: ClassificationCreateInput): Promise<Classification> {
		const language = await this.languages.findBySlug(input.languageSlug);
		if (!language) throw new Error(`Language "${input.languageSlug}" was not found.`);
		return this.vocabulary.createClassification(language.id, input.name, input.colorToken);
	}

	async deleteClassification(id: string): Promise<boolean> {
		return this.vocabulary.deleteClassification(id);
	}

	async createItem(input: VocabularyCreateInput): Promise<VocabularyItem> {
		const language = await this.languages.findBySlug(input.languageSlug);
		if (!language) throw new Error(`Language "${input.languageSlug}" was not found.`);

		const now = Date.now();
		const created = await this.vocabulary.insertItem({
			id: randomUUID(),
			languageId: language.id,
			classificationId: input.classificationId ?? null,
			itemType: input.itemType,
			term: input.term,
			meaning: input.meaning,
			phonetic: input.phonetic ?? null,
			exampleSentence: input.exampleSentence ?? null,
			exampleTranslation: input.exampleTranslation ?? null,
			cefrLevel: input.cefrLevel ?? language.cefrLevel,
			partOfSpeech: input.partOfSpeech ?? null,
			audioPath: input.audioPath ?? null,
			sourceDocumentId: input.sourceDocumentId ?? null,
			sourceExcerpt: input.sourceExcerpt ?? null,
			metadata: input.metadata,
			tags: input.tags,
			notes: input.notes ?? null,
			isFavorite: input.isFavorite,
			createdAt: now,
			updatedAt: now
		});

		if (input.createFlashcard) {
			await this.vocabulary.ensureDefaultFlashcard(created.id, language.id);
		}
		return created;
	}

	async updateItem(id: string, patch: VocabularyUpdateInput): Promise<VocabularyItem> {
		const updated = await this.vocabulary.updateItem(id, patch);
		if (!updated) throw new VocabularyNotFoundError(id);
		return updated;
	}

	async deleteItem(id: string): Promise<void> {
		const deleted = await this.vocabulary.softDeleteItem(id);
		if (!deleted) throw new VocabularyNotFoundError(id);
	}

	async saveAudioAttachment(languageSlug: string, fileName: string, bytes: Uint8Array): Promise<string> {
		const ext = extname(fileName).toLowerCase();
		if (!ALLOWED_AUDIO_EXTS.has(ext)) {
			throw new AudioUploadError(`Unsupported audio format "${ext}". Allowed: .mp3, .wav, .ogg, .m4a.`);
		}
		if (bytes.byteLength === 0 || bytes.byteLength > MAX_AUDIO_BYTES) {
			throw new AudioUploadError('Audio file must be between 1 byte and 10 MB.');
		}
		const language = await this.languages.findBySlug(languageSlug);
		if (!language) throw new Error(`Language "${languageSlug}" was not found.`);

		const root = await this.vaultAdapter.pathGuard.getCanonicalRoot().catch(() => {
			throw new VaultNotAccessibleError('Connect an Obsidian vault folder in Settings before uploading audio clips.');
		});

		const audioDir = join(root, language.name, '_attachments', 'audio');
		await mkdir(audioDir, { recursive: true });
		const targetRel = `${language.name}/_attachments/audio/${randomUUID()}${ext}`;
		const resolved = await this.vaultAdapter.pathGuard.resolveForCreate(targetRel);
		await writeFile(resolved.absolutePath, bytes);
		return resolved.relativePath;
	}

	async exportForLanguage(languageSlug: string, format: 'csv' | 'md'): Promise<{ filename: string; contentType: string; body: string }> {
		const language = await this.languages.findBySlug(languageSlug);
		if (!language) throw new Error(`Language "${languageSlug}" was not found.`);
		const { items, classifications } = await this.listForLanguage(languageSlug);

		if (format === 'csv') {
			return {
				filename: `${language.slug}-vocabulary.csv`,
				contentType: 'text/csv; charset=utf-8',
				body: exportVocabularyCsv(items, classifications)
			};
		}
		return {
			filename: `${language.slug}-vocabulary.md`,
			contentType: 'text/markdown; charset=utf-8',
			body: exportVocabularyMarkdown(language.name, items, classifications)
		};
	}

	async previewImport(input: Pick<VocabImportRequestInput, 'languageSlug' | 'format' | 'content'>): Promise<VocabImportPreviewItem[]> {
		const language = await this.languages.findBySlug(input.languageSlug);
		if (!language) throw new Error(`Language "${input.languageSlug}" was not found.`);

		const candidates = input.format === 'csv' ? parseVocabularyCsv(input.content) : parseVocabularyMarkdown(input.content);
		const existingItems = await this.vocabulary.listItems(language.id);
		const byId = new Map(existingItems.map((item) => [item.id, item]));
		const byTerm = new Map(existingItems.map((item) => [item.term.toLowerCase(), item]));

		return candidates.map((candidate, index) => {
			if (candidate.id && byId.has(candidate.id)) {
				const existing = byId.get(candidate.id)!;
				if (isSameContent(existing, candidate)) {
					return { index, candidate, status: 'unchanged', existingItem: existing };
				}
				return { index, candidate, status: 'conflict_id', existingItem: existing };
			}
			const dup = byTerm.get(candidate.term.toLowerCase());
			if (dup) {
				return { index, candidate, status: 'duplicate_term', existingItem: dup };
			}
			return { index, candidate, status: 'new' };
		});
	}

	async commitImport(input: VocabImportRequestInput): Promise<{ created: number; updated: number; skipped: number }> {
		const language = await this.languages.findBySlug(input.languageSlug);
		if (!language) throw new Error(`Language "${input.languageSlug}" was not found.`);

		const preview = await this.previewImport(input);
		const resolutions = input.resolutions ?? {};
		let created = 0;
		let updated = 0;
		let skipped = 0;

		for (const entry of preview) {
			const defaultAction: VocabImportResolutionAction =
				entry.status === 'new' ? 'create' : entry.status === 'unchanged' ? 'skip' : 'keep_local';
			const action = resolutions[String(entry.index)] ?? defaultAction;

			if (action === 'skip' || action === 'keep_local') {
				skipped++;
				continue;
			}

			let classificationId: string | null = null;
			if (entry.candidate.classificationName) {
				const cls = await this.vocabulary.createClassification(
					language.id,
					entry.candidate.classificationName,
					'sage'
				);
				classificationId = cls.id;
			}

			if (action === 'use_imported' && entry.existingItem) {
				await this.vocabulary.updateItem(entry.existingItem.id, {
					itemType: entry.candidate.itemType,
					term: entry.candidate.term,
					meaning: entry.candidate.meaning,
					phonetic: entry.candidate.phonetic ?? null,
					exampleSentence: entry.candidate.exampleSentence ?? null,
					exampleTranslation: entry.candidate.exampleTranslation ?? null,
					cefrLevel: entry.candidate.cefrLevel ?? null,
					partOfSpeech: entry.candidate.partOfSpeech ?? null,
					classificationId,
					metadata: entry.candidate.metadata,
					tags: entry.candidate.tags,
					notes: entry.candidate.notes ?? null
				});
				updated++;
				continue;
			}

			// 'create' or 'import_as_copy'
			const now = Date.now();
			const newId = action === 'import_as_copy' || !entry.candidate.id ? randomUUID() : entry.candidate.id;
			const inserted = await this.vocabulary.insertItem({
				id: newId,
				languageId: language.id,
				classificationId,
				itemType: entry.candidate.itemType,
				term: entry.candidate.term,
				meaning: entry.candidate.meaning,
				phonetic: entry.candidate.phonetic ?? null,
				exampleSentence: entry.candidate.exampleSentence ?? null,
				exampleTranslation: entry.candidate.exampleTranslation ?? null,
				cefrLevel: entry.candidate.cefrLevel ?? language.cefrLevel,
				partOfSpeech: entry.candidate.partOfSpeech ?? null,
				audioPath: null,
				sourceDocumentId: null,
				sourceExcerpt: null,
				metadata: entry.candidate.metadata,
				tags: entry.candidate.tags,
				notes: entry.candidate.notes ?? null,
				isFavorite: false,
				createdAt: now,
				updatedAt: now
			});
			await this.vocabulary.ensureDefaultFlashcard(inserted.id, language.id);
			created++;
		}

		return { created, updated, skipped };
	}
}
