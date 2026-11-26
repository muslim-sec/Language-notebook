import { Document, isMap, parseDocument, stringify } from 'yaml';
import type { KanbanStatus } from '$lib/shared/contracts';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/;

export class MalformedFrontmatterError extends Error {
	constructor(message = 'Existing YAML frontmatter contains syntax errors and was not modified.') {
		super(message);
	}
}

export type FrontmatterPatch = {
	id?: string;
	language?: string;
	docType?: string;
	title?: string;
	status?: KanbanStatus;
	level?: string | null;
	tags?: string[];
	revisionDueAt?: number | null;
};

function formatIsoDate(epochMs: number): string {
	return new Date(epochMs).toISOString().slice(0, 10);
}

/**
 * AST-preserving YAML frontmatter patcher.
 * Modifies only the YAML header via `yaml` `parseDocument` and re-attaches the Markdown body byte-for-byte.
 */
export function patchMarkdownFrontmatter(rawContent: string, patch: FrontmatterPatch): string {
	const match = rawContent.match(FRONTMATTER_REGEX);

	if (!match) {
		const metadata: Record<string, unknown> = {};
		if (patch.id !== undefined) metadata.id = patch.id;
		if (patch.language !== undefined) metadata.language = patch.language;
		if (patch.docType !== undefined) metadata.doc_type = patch.docType;
		if (patch.title !== undefined) metadata.title = patch.title;
		if (patch.level) metadata.level = patch.level;
		if (patch.status !== undefined) metadata.status = patch.status;
		if (patch.tags !== undefined) metadata.tags = patch.tags;
		if (patch.revisionDueAt) metadata.revision_due_at = formatIsoDate(patch.revisionDueAt);

		const yamlText = stringify(metadata).trimEnd();
		const separator = rawContent.startsWith('\n') || rawContent.startsWith('\r\n') ? '\n' : '\n\n';
		return `---\n${yamlText}\n---${separator}${rawContent}`;
	}

	const yamlBlock = match[1] ?? '';
	const trailingNewline = match[2] ?? '\n';
	const exactBody = rawContent.slice(match[0].length);

	const parsed = parseDocument(yamlBlock);
	if (parsed.errors.length > 0) {
		throw new MalformedFrontmatterError(
			`YAML frontmatter error: ${parsed.errors[0]?.message ?? 'invalid YAML syntax'}`
		);
	}

	let doc: Document;
	if (!parsed.contents) {
		doc = new Document({});
	} else if (isMap(parsed.contents)) {
		doc = parsed as unknown as Document;
	} else {
		throw new MalformedFrontmatterError('YAML frontmatter root must be a key-value mapping.');
	}

	const setOrDelete = (key: string, value: unknown) => {
		if (value === undefined) return;
		if (value === null) {
			doc.delete(key);
		} else {
			doc.set(key, value);
		}
	};

	setOrDelete('id', patch.id);
	setOrDelete('language', patch.language);
	setOrDelete('doc_type', patch.docType);
	setOrDelete('title', patch.title);
	setOrDelete('status', patch.status);
	setOrDelete('level', patch.level);
	setOrDelete('tags', patch.tags);
	if (patch.revisionDueAt !== undefined) {
		setOrDelete('revision_due_at', patch.revisionDueAt === null ? null : formatIsoDate(patch.revisionDueAt));
	}

	const updatedYaml = doc.toString().trimEnd();
	return `---\n${updatedYaml}\n---${trailingNewline}${exactBody}`;
}
