import type { Language } from '$lib/shared/contracts';

export type StarterGrammarLessonTemplate = {
	key: 'alphabet' | 'insults';
	title: string;
	level: string;
	tags: string[];
	body: string;
};

/**
 * Universal starter grammar lessons provisioned automatically for every new language
 * so learners always start with Alphabet & Pronunciation and Slang & Insults notebooks.
 */
export function buildStarterGrammarLessons(language: Pick<Language, 'name' | 'nativeName' | 'slug'>): StarterGrammarLessonTemplate[] {
	const displayNative = language.nativeName ? ` (${language.nativeName})` : '';
	return [
		{
			key: 'alphabet',
			title: 'Alphabet and Pronunciation',
			level: 'A1',
			tags: ['alphabet', 'pronunciation'],
			body: [
				`# ${language.name}${displayNative} — Alphabet & Pronunciation`,
				'',
				'Use this lesson to track letters, sounds, stress patterns, and pronunciation pitfalls.',
				'',
				'| Letter / Symbol | Sound / IPA | Example Word | Notes |',
				'| --- | --- | --- | --- |',
				'| — | — | — | Add your first sound note here |',
				'',
				'## Key Pronunciation Rules',
				'',
				'- Note vowel reduction, word stress, or tone rules here.',
				'- Highlight any example word in preview mode and press `Cmd/Ctrl+Shift+V` to Quick-Add it to Vocabulary.'
			].join('\n')
		},
		{
			key: 'insults',
			title: 'Slang and Insults',
			level: 'A1',
			tags: ['slang', 'insults', 'culture'],
			body: [
				`# ${language.name}${displayNative} — Slang & Insults`,
				'',
				'Real-world colloquial expressions, street slang, and sharp phrases you hear in movies or everyday speech—plus register warnings so you know when NOT to use them.',
				'',
				'| Expression | Literal Meaning | Real Meaning | Register / Caution |',
				'| --- | --- | --- | --- |',
				'| — | — | — | Mild / Informal / Avoid in formal settings |',
				'',
				'## Cultural Notes',
				'',
				'- Record context, tone, and polite alternatives beside each expression.'
			].join('\n')
		}
	];
}
