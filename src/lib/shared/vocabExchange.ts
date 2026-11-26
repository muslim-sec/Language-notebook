import type { Classification, VocabImportCandidate, VocabularyItem, VocabularyItemType } from './contracts';

const CSV_HEADERS = [
	'id',
	'item_type',
	'term',
	'meaning',
	'phonetic',
	'example_sentence',
	'example_translation',
	'cefr_level',
	'part_of_speech',
	'classification',
	'tags',
	'metadata_json',
	'notes'
] as const;

function escapeCsvCell(value: string): string {
	if (/[",\r\n]/.test(value)) {
		return `"${value.replaceAll('"', '""')}"`;
	}
	return value;
}

function escapeMarkdownCell(value: string): string {
	return value.replaceAll('|', '\\|').replace(/\r?\n/g, ' ').trim();
}

function unescapeMarkdownCell(value: string): string {
	return value.replaceAll('\\|', '|').trim();
}

export function exportVocabularyCsv(items: VocabularyItem[], classifications: Classification[]): string {
	const classById = new Map(classifications.map((c) => [c.id, c.name]));
	const lines: string[] = [CSV_HEADERS.join(',')];

	for (const item of items) {
		const row = [
			item.id,
			item.itemType,
			item.term,
			item.meaning,
			item.phonetic ?? '',
			item.exampleSentence ?? '',
			item.exampleTranslation ?? '',
			item.cefrLevel ?? '',
			item.partOfSpeech ?? '',
			item.classificationId ? (classById.get(item.classificationId) ?? '') : '',
			item.tags.join(';'),
			JSON.stringify(item.metadata),
			item.notes ?? ''
		];
		lines.push(row.map(escapeCsvCell).join(','));
	}
	return `${lines.join('\n')}\n`;
}

export function exportVocabularyMarkdown(
	languageName: string,
	items: VocabularyItem[],
	classifications: Classification[]
): string {
	const classById = new Map(classifications.map((c) => [c.id, c.name]));
	const header = [
		`# ${languageName} Vocabulary`,
		'',
		'| Term | Meaning | Type | Phonetic | Example | Translation | Level | Classification | Tags | Metadata |',
		'| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
	];

	for (const item of items) {
		const idAnchor = `<!-- id:${item.id} -->`;
		const cols = [
			`${escapeMarkdownCell(item.term)} ${idAnchor}`,
			escapeMarkdownCell(item.meaning),
			item.itemType,
			escapeMarkdownCell(item.phonetic ?? ''),
			escapeMarkdownCell(item.exampleSentence ?? ''),
			escapeMarkdownCell(item.exampleTranslation ?? ''),
			escapeMarkdownCell(item.cefrLevel ?? ''),
			escapeMarkdownCell(item.classificationId ? (classById.get(item.classificationId) ?? '') : ''),
			escapeMarkdownCell(item.tags.join(', ')),
			escapeMarkdownCell(JSON.stringify(item.metadata))
		];
		header.push(`| ${cols.join(' | ')} |`);
	}
	return `${header.join('\n')}\n`;
}

function parseCsvRows(raw: string): string[][] {
	const rows: string[][] = [];
	let currentRow: string[] = [];
	let currentCell = '';
	let inQuotes = false;

	for (let i = 0; i < raw.length; i++) {
		const ch = raw[i]!;
		if (inQuotes) {
			if (ch === '"' && raw[i + 1] === '"') {
				currentCell += '"';
				i++;
			} else if (ch === '"') {
				inQuotes = false;
			} else {
				currentCell += ch;
			}
		} else if (ch === '"') {
			inQuotes = true;
		} else if (ch === ',') {
			currentRow.push(currentCell);
			currentCell = '';
		} else if (ch === '\n' || ch === '\r') {
			if (ch === '\r' && raw[i + 1] === '\n') i++;
			currentRow.push(currentCell);
			if (currentRow.some((cell) => cell.trim() !== '')) rows.push(currentRow);
			currentRow = [];
			currentCell = '';
		} else {
			currentCell += ch;
		}
	}
	currentRow.push(currentCell);
	if (currentRow.some((cell) => cell.trim() !== '')) rows.push(currentRow);
	return rows;
}

function safeParseMetadata(raw: string | undefined): Record<string, string> {
	if (!raw?.trim()) return {};
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		const out: Record<string, string> = {};
		for (const [k, v] of Object.entries(parsed)) {
			if (typeof v === 'string' && v.trim()) out[k] = v.trim();
		}
		return out;
	} catch {
		return {};
	}
}

function normalizeItemType(raw: string | undefined): VocabularyItemType {
	return raw?.trim().toLowerCase() === 'idiom' ? 'idiom' : 'word';
}

export function parseVocabularyCsv(content: string): VocabImportCandidate[] {
	const rows = parseCsvRows(content);
	if (rows.length < 2) return [];
	const headers = rows[0]!.map((h) => h.trim().toLowerCase());
	const col = (row: string[], name: string): string => {
		const index = headers.indexOf(name);
		return index >= 0 ? (row[index] ?? '').trim() : '';
	};

	const candidates: VocabImportCandidate[] = [];
	for (const row of rows.slice(1)) {
		const term = col(row, 'term') || col(row, 'word');
		const meaning = col(row, 'meaning') || col(row, 'translation');
		if (!term || !meaning) continue;
		const id = col(row, 'id') || undefined;
		const tagsRaw = col(row, 'tags');
		candidates.push({
			id,
			itemType: normalizeItemType(col(row, 'item_type') || col(row, 'type')),
			term,
			meaning,
			phonetic: col(row, 'phonetic') || null,
			exampleSentence: col(row, 'example_sentence') || col(row, 'example') || null,
			exampleTranslation: col(row, 'example_translation') || null,
			cefrLevel: col(row, 'cefr_level') || col(row, 'level') || null,
			partOfSpeech: col(row, 'part_of_speech') || null,
			classificationName: col(row, 'classification') || null,
			tags: tagsRaw
				? tagsRaw
						.split(/[;,]/)
						.map((t) => t.trim())
						.filter(Boolean)
				: [],
			metadata: safeParseMetadata(col(row, 'metadata_json') || col(row, 'metadata')),
			notes: col(row, 'notes') || null
		});
	}
	return candidates;
}

export function parseVocabularyMarkdown(content: string): VocabImportCandidate[] {
	const lines = content
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.startsWith('|') && line.endsWith('|'));

	if (lines.length < 3) return [];

	const splitRow = (line: string): string[] => {
		const inner = line.slice(1, -1);
		const cells: string[] = [];
		let cur = '';
		for (let i = 0; i < inner.length; i++) {
			if (inner[i] === '\\' && inner[i + 1] === '|') {
				cur += '|';
				i++;
			} else if (inner[i] === '|') {
				cells.push(unescapeMarkdownCell(cur));
				cur = '';
			} else {
				cur += inner[i];
			}
		}
		cells.push(unescapeMarkdownCell(cur));
		return cells;
	};

	const headers = splitRow(lines[0]!).map((h) => h.toLowerCase());
	const dataLines = lines.slice(2);
	const candidates: VocabImportCandidate[] = [];

	for (const line of dataLines) {
		const cells = splitRow(line);
		const get = (...names: string[]): string => {
			for (const name of names) {
				const idx = headers.indexOf(name);
				if (idx >= 0 && cells[idx] !== undefined) return cells[idx]!.trim();
			}
			return '';
		};

		const rawTerm = get('term', 'word', 'idiom');
		const idMatch = rawTerm.match(/<!--\s*id:([^\s>]+)\s*-->/);
		const id = idMatch?.[1]?.trim() || (get('id') || undefined);
		const term = rawTerm.replace(/<!--\s*id:[^\s>]+\s*-->/g, '').trim();
		const meaning = get('meaning', 'definition');
		if (!term || !meaning) continue;

		const tagsRaw = get('tags');
		candidates.push({
			id,
			itemType: normalizeItemType(get('type', 'item_type')),
			term,
			meaning,
			phonetic: get('phonetic') || null,
			exampleSentence: get('example', 'example sentence', 'example_sentence') || null,
			exampleTranslation: get('translation', 'example translation', 'example_translation') || null,
			cefrLevel: get('level', 'cefr', 'cefr_level') || null,
			partOfSpeech: get('part of speech', 'pos', 'part_of_speech') || null,
			classificationName: get('classification', 'clasification') || null,
			tags: tagsRaw
				? tagsRaw
						.split(/[;,]/)
						.map((t) => t.trim())
						.filter(Boolean)
				: [],
			metadata: safeParseMetadata(get('metadata', 'metadata_json')),
			notes: get('notes') || null
		});
	}

	return candidates;
}
