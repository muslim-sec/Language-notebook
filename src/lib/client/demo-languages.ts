export type WorkspaceSection =
	| 'grammar'
	| 'exercises'
	| 'vocabulary'
	| 'idioms'
	| 'flashcards'
	| 'planner'
	| 'tasks'
	| 'calendar'
	| 'notes'
	| 'resources';

export type DemoLanguage = {
	slug: 'russian' | 'turkish' | 'english';
	name: string;
	nativeName: string;
	level: string;
	accent: 'rose' | 'sage' | 'cobalt';
	dictionary: string;
	grammar: { title: string; level: string; status: string; due?: string }[];
	vocabulary: { term: string; meaning: string; phonetic: string; category: string }[];
	idioms: { term: string; meaning: string }[];
	tasks: { title: string; date: string; minutes: number; done?: boolean }[];
};

export const sections: { id: WorkspaceSection; label: string }[] = [
	{ id: 'grammar', label: 'Grammar' },
	{ id: 'exercises', label: 'Exercises' },
	{ id: 'vocabulary', label: 'Vocabulary' },
	{ id: 'idioms', label: 'Idioms' },
	{ id: 'flashcards', label: 'Flashcards' },
	{ id: 'planner', label: 'Planning' },
	{ id: 'tasks', label: 'Tasks' },
	{ id: 'calendar', label: 'Calendar' },
	{ id: 'notes', label: 'Notes & Writing' },
	{ id: 'resources', label: 'Resources' }
];

export const languages: DemoLanguage[] = [
	{
		slug: 'russian', name: 'Russian', nativeName: 'Русский', level: 'A1', accent: 'rose', dictionary: 'Reverso Context',
		grammar: [
			{ title: 'الأبجدية الروسية', level: 'A1', status: 'In progress', due: 'Dec 03' },
			{ title: 'Grammatical gender', level: 'A1', status: 'Not started' },
			{ title: 'Present-tense verbs', level: 'A1', status: 'To revise', due: 'Nov 29' },
			{ title: 'Simple sentences', level: 'A1', status: 'Done' }
		],
		vocabulary: [
			{ term: 'молоко', meaning: 'milk', phonetic: 'malakó', category: 'Food' },
			{ term: 'говорить', meaning: 'to speak', phonetic: 'gavarítʹ', category: 'Verb' },
			{ term: 'сегодня', meaning: 'today', phonetic: 'sivódnya', category: 'Time' }
		],
		idioms: [{ term: 'ни пуха ни пера', meaning: 'break a leg' }, { term: 'дело в шляпе', meaning: 'it is in the bag' }],
		tasks: [{ title: 'Review alphabet lesson', date: 'Today · 18:00', minutes: 25 }, { title: 'Add ten new words', date: 'Tomorrow', minutes: 15 }, { title: 'Read a short dialogue', date: 'Sat, Nov 28', minutes: 20, done: true }]
	},
	{
		slug: 'turkish', name: 'Turkish', nativeName: 'Türkçe', level: 'A1', accent: 'sage', dictionary: 'Tureng',
		grammar: [
			{ title: 'Vowel harmony', level: 'A1', status: 'In progress', due: 'Dec 01' },
			{ title: 'Personal suffixes', level: 'A1', status: 'Not started' },
			{ title: 'Present continuous tense', level: 'A1', status: 'To revise', due: 'Nov 30' }
		],
		vocabulary: [
			{ term: 'merhaba', meaning: 'hello', phonetic: 'merhaba', category: 'Greeting' },
			{ term: 'kitap', meaning: 'book', phonetic: 'kitap', category: 'Noun' },
			{ term: 'çalışmak', meaning: 'to study', phonetic: 'çalışmak', category: 'Verb' }
		],
		idioms: [{ term: 'eline sağlık', meaning: 'well done / health to your hands' }, { term: 'gözün aydın', meaning: 'congratulations' }],
		tasks: [{ title: 'Complete vowel harmony drill', date: 'Today · 19:00', minutes: 20 }, { title: 'Listen to beginner dialogue', date: 'Friday', minutes: 15 }, { title: 'Review suffix notes', date: 'Sunday', minutes: 25 }]
	},
	{
		slug: 'english', name: 'English', nativeName: 'English', level: 'B1', accent: 'cobalt', dictionary: 'Cambridge Dictionary',
		grammar: [
			{ title: 'Present perfect vs past simple', level: 'B1', status: 'In progress', due: 'Dec 04' },
			{ title: 'Conditionals: zero and first', level: 'B1', status: 'Not started' },
			{ title: 'British pronunciation notes', level: 'B1', status: 'Done' }
		],
		vocabulary: [
			{ term: 'thoughtful', meaning: 'considerate; showing care', phonetic: 'θɔːtfəl', category: 'Adjective' },
			{ term: 'reliable', meaning: 'can be trusted', phonetic: 'rɪlaɪəbəl', category: 'Adjective' },
			{ term: 'improve', meaning: 'to become better', phonetic: 'ɪmpruːv', category: 'Verb' }
		],
		idioms: [{ term: 'on the same page', meaning: 'in agreement' }, { term: 'a piece of cake', meaning: 'very easy' }],
		tasks: [{ title: 'Listen to BBC Learning English', date: 'Today · 20:00', minutes: 20 }, { title: 'Write a short paragraph', date: 'Tomorrow', minutes: 20 }, { title: 'Review pronunciation notes', date: 'Monday', minutes: 15 }]
	}
];

export function findLanguage(slug: string): DemoLanguage | undefined {
	return languages.find((language) => language.slug === slug);
}

export function isWorkspaceSection(value: string): value is WorkspaceSection {
	return sections.some((section) => section.id === value);
}
