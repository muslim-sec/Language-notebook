export type VocabMetadataFieldSpec = {
	key: string;
	label: string;
	placeholder: string;
};

const BUILTIN_PRESETS: Record<string, readonly VocabMetadataFieldSpec[]> = {
	russian: [
		{ key: 'stress', label: 'Stress Form', placeholder: 'молоко́' },
		{ key: 'gender', label: 'Gender', placeholder: 'masculine / feminine / neuter' },
		{ key: 'aspect', label: 'Verb Aspect', placeholder: 'imperfective / perfective' },
		{ key: 'cases', label: 'Key Case Forms', placeholder: 'gen. молока́' }
	],
	chinese: [
		{ key: 'pinyin', label: 'Pinyin', placeholder: 'xuéxí' },
		{ key: 'tone', label: 'Tone Pattern', placeholder: '2-2' },
		{ key: 'traditional', label: 'Traditional', placeholder: '學習' },
		{ key: 'measure_word', label: 'Measure Word', placeholder: '个 / 本' }
	],
	turkish: [
		{ key: 'root', label: 'Root', placeholder: 'çalış-' },
		{ key: 'suffixes', label: 'Suffixes', placeholder: '-mak / -ıyor' },
		{ key: 'vowel_harmony', label: 'Vowel Harmony', placeholder: 'back-unrounded' }
	],
	arabic: [
		{ key: 'diacritics', label: 'Vocalized (Tashkeel)', placeholder: 'كِتَابٌ' },
		{ key: 'root', label: 'Triliteral Root', placeholder: 'ك-ت-ب' },
		{ key: 'plural', label: 'Plural Form', placeholder: 'كُتُب' }
	],
	japanese: [
		{ key: 'kana', label: 'Kana Reading', placeholder: 'べんきょう' },
		{ key: 'pitch_accent', label: 'Pitch Accent', placeholder: '0 (heiban)' }
	]
};

export function getVocabMetadataFields(languageSlug: string, vocabSchemaJson?: string | null): VocabMetadataFieldSpec[] {
	if (vocabSchemaJson) {
		try {
			const parsed = JSON.parse(vocabSchemaJson);
			if (Array.isArray(parsed) && parsed.length > 0) {
				const custom = parsed
					.filter((item): item is VocabMetadataFieldSpec => typeof item?.key === 'string' && typeof item?.label === 'string')
					.map((item) => ({
						key: item.key,
						label: item.label,
						placeholder: typeof item.placeholder === 'string' ? item.placeholder : ''
					}));
				if (custom.length > 0) return custom;
			}
		} catch {
			// Fall back to built-in language preset.
		}
	}
	const key = languageSlug.trim().toLowerCase();
	if (key === 'ru') return [...BUILTIN_PRESETS.russian!];
	if (key === 'zh' || key === 'mandarin') return [...BUILTIN_PRESETS.chinese!];
	if (key === 'tr') return [...BUILTIN_PRESETS.turkish!];
	if (key === 'ar') return [...BUILTIN_PRESETS.arabic!];
	if (key === 'ja') return [...BUILTIN_PRESETS.japanese!];
	return [...(BUILTIN_PRESETS[key] ?? [])];
}
