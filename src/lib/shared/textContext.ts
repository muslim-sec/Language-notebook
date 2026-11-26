const SENTENCE_TERMINATORS = new Set(['.', '!', '?', '؟', '。', '！', '？', '\n']);
const MAX_EXCERPT_LENGTH = 260;

/**
 * Pure BiDi sentence-boundary extractor for Quick-Add from Markdown preview.
 * Works across mixed Arabic RTL, Cyrillic, Latin, and CJK punctuation without relying on DOM APIs.
 */
export function extractSentenceContext(blockText: string, selectedTerm: string, selectionOffset?: number): string {
	const normalized = blockText.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
	const term = selectedTerm.trim();
	if (!normalized) return term;
	if (!term) return normalized.slice(0, MAX_EXCERPT_LENGTH);

	let anchorIndex =
		typeof selectionOffset === 'number' && selectionOffset >= 0 && selectionOffset < normalized.length
			? selectionOffset
			: normalized.indexOf(term);

	if (anchorIndex === -1) {
		anchorIndex = normalized.toLowerCase().indexOf(term.toLowerCase());
	}
	if (anchorIndex === -1) {
		return normalized.length <= MAX_EXCERPT_LENGTH
			? normalized
			: `${normalized.slice(0, MAX_EXCERPT_LENGTH - 1).trimEnd()}…`;
	}

	let start = anchorIndex;
	while (start > 0 && !SENTENCE_TERMINATORS.has(normalized[start - 1] ?? '')) {
		start--;
	}

	let end = anchorIndex + term.length;
	while (end < normalized.length) {
		const ch = normalized[end] ?? '';
		end++;
		if (SENTENCE_TERMINATORS.has(ch)) break;
	}

	const sentence = normalized.slice(start, end).trim();
	if (sentence.length <= MAX_EXCERPT_LENGTH) {
		return sentence;
	}

	// Clamp around the selected term cleanly if the paragraph lacks sentence punctuation.
	const relativeTermPos = Math.max(0, anchorIndex - start);
	const halfWindow = Math.floor((MAX_EXCERPT_LENGTH - term.length) / 2);
	const sliceStart = Math.max(0, relativeTermPos - halfWindow);
	const sliceEnd = Math.min(sentence.length, sliceStart + MAX_EXCERPT_LENGTH);
	const prefix = sliceStart > 0 ? '…' : '';
	const suffix = sliceEnd < sentence.length ? '…' : '';
	return `${prefix}${sentence.slice(sliceStart, sliceEnd).trim()}${suffix}`;
}
