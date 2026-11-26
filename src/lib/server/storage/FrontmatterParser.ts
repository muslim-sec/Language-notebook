import { parseDocument, stringify } from 'yaml';
import type { KanbanStatus, VaultDocType } from '$lib/shared/contracts';
import { kanbanStatusSchema, vaultDocTypeSchema } from '$lib/shared/schemas';

export type ParsedFrontmatter = {
	id?: string;
	language?: string;
	docType?: VaultDocType;
	title?: string;
	level?: string;
	status?: KanbanStatus;
	tags: string[];
	revisionDueAt?: number;
};

export type ParsedMarkdownFile = {
	hasFrontmatter: boolean;
	frontmatter: ParsedFrontmatter;
	body: string;
};

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function parseDateToEpoch(value: unknown): number | undefined {
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	if (typeof value === 'string' && value.trim()) {
		const parsed = Date.parse(value.trim());
		if (!Number.isNaN(parsed)) return parsed;
	}
	return undefined;
}

function normalizeTags(value: unknown): string[] {
	if (Array.isArray(value)) {
		return value.map((item) => String(item).trim()).filter(Boolean);
	}
	if (typeof value === 'string') {
		return value
			.split(',')
			.map((item) => item.trim())
			.filter(Boolean);
	}
	return [];
}

/** Extracts YAML frontmatter safely without failing on malformed Obsidian notes. */
export function parseMarkdownDocument(rawContent: string): ParsedMarkdownFile {
	const match = rawContent.match(FRONTMATTER_REGEX);
	if (!match) {
		return { hasFrontmatter: false, frontmatter: { tags: [] }, body: rawContent };
	}

	const yamlBlock = match[1] ?? '';
	const body = rawContent.slice(match[0].length);

	try {
		const doc = parseDocument(yamlBlock);
		if (doc.errors.length > 0) {
			return { hasFrontmatter: true, frontmatter: { tags: [] }, body };
		}
		const obj = doc.toJS() as Record<string, unknown> | null;
		if (!obj || typeof obj !== 'object') {
			return { hasFrontmatter: true, frontmatter: { tags: [] }, body };
		}

		const docTypeCandidate = vaultDocTypeSchema.safeParse(obj.doc_type ?? obj.type);
		const statusCandidate = kanbanStatusSchema.safeParse(obj.status);

		return {
			hasFrontmatter: true,
			frontmatter: {
				id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : undefined,
				language: typeof obj.language === 'string' && obj.language.trim() ? obj.language.trim().toLowerCase() : undefined,
				docType: docTypeCandidate.success ? docTypeCandidate.data : undefined,
				title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : undefined,
				level: typeof obj.level === 'string' && obj.level.trim() ? obj.level.trim() : undefined,
				status: statusCandidate.success ? statusCandidate.data : undefined,
				tags: normalizeTags(obj.tags),
				revisionDueAt: parseDateToEpoch(obj.revision_due_at)
			},
			body
		};
	} catch {
		return { hasFrontmatter: true, frontmatter: { tags: [] }, body };
	}
}

export function buildMarkdownDocument(params: {
	id: string;
	languageSlug: string;
	docType: VaultDocType;
	title: string;
	level?: string | null;
	status?: KanbanStatus;
	body?: string;
}): string {
	const metadata: Record<string, unknown> = {
		id: params.id,
		language: params.languageSlug,
		doc_type: params.docType,
		title: params.title,
		status: params.status ?? 'not_started',
		tags: [],
		created_at: new Date().toISOString()
	};
	if (params.level) {
		metadata.level = params.level;
	}
	const yamlText = stringify(metadata).trimEnd();
	const bodyContent = params.body?.trim() ? params.body : `# ${params.title}\n\n`;
	return `---\n${yamlText}\n---\n\n${bodyContent}`;
}
