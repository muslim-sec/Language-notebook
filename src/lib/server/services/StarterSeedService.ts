import { join } from 'node:path';
import type { KanbanStatus } from '$lib/shared/contracts';
import type { SettingsRepository } from '$lib/server/repositories/SettingsRepository';
import type { ObsidianVaultAdapter } from '$lib/server/storage/ObsidianVaultAdapter';
import type { CalendarService } from './CalendarService';
import type { GrammarKanbanService } from './GrammarKanbanService';
import type { LanguageService } from './LanguageService';
import type { ResourceService } from './ResourceService';
import type { VaultService } from './VaultService';
import type { VocabularyService } from './VocabularyService';

const DEFAULT_ENGLISH_SEED_KEY = 'seed.defaultEnglish.v1';
const PERSONAL_RUSSIAN_SEED_KEY = 'seed.personalRussian.v1';
const MS_PER_DAY = 86_400_000;

/**
 * Owns idempotent onboarding seeds using only domain services (zero direct fs/SQLite leakage).
 * - `seedDefaultEnglishIfEmpty`: universal starter demo for every fresh user.
 * - `seedPersonalRussian`: explicit local-only personal Russian seed extracted from Notion PNG references.
 */
export class StarterSeedService {
	constructor(
		private readonly settings: SettingsRepository,
		private readonly vaultAdapter: ObsidianVaultAdapter,
		private readonly vaultService: VaultService,
		private readonly languageService: LanguageService,
		private readonly grammarKanbanService: GrammarKanbanService,
		private readonly vocabularyService: VocabularyService,
		private readonly calendarService: CalendarService,
		private readonly resourceService: ResourceService
	) {}

	async #ensureAccessibleVault(defaultVaultPath?: string, watch = false): Promise<boolean> {
		const status = await this.vaultService.getStatus();
		if (status.isAccessible) return true;
		if (status.isConfigured) return false;

		const targetPath = defaultVaultPath ?? process.env.LANGUAGE_NOTEBOOK_STARTER_VAULT_PATH ?? join(process.cwd(), 'data', 'vault');
		await this.vaultAdapter.ensureStarterVaultDir(targetPath);
		const configured = await this.vaultService.configureVaultPath(targetPath, { watch });
		return configured.isAccessible;
	}

	async seedDefaultEnglishIfEmpty(
		options: { defaultVaultPath?: string; watch?: boolean } = {}
	): Promise<{ seeded: boolean }> {
		const stored = await this.settings.getGlobalValues([DEFAULT_ENGLISH_SEED_KEY]);
		if (stored.get(DEFAULT_ENGLISH_SEED_KEY) === 'true') {
			return { seeded: false };
		}

		const existingLanguages = await this.languageService.list({ includeArchived: true });
		if (existingLanguages.length > 0) {
			await this.settings.upsertGlobalValues([[DEFAULT_ENGLISH_SEED_KEY, 'true']]);
			return { seeded: false };
		}

		const hasVault = await this.#ensureAccessibleVault(options.defaultVaultPath, options.watch ?? false);

		await this.languageService.create({
			slug: 'english',
			name: 'English',
			nativeName: 'English',
			flagCode: 'GB',
			coverImageUrl: 'preset:cobalt',
			cefrLevel: 'B1',
			dictionaryUrl: 'https://dictionary.cambridge.org/',
			speechLang: 'en-GB',
			vocabSchemaJson: '[]'
		});

		const now = Date.now();

		// 1. Grammar Kanban — 5 lessons covering all 5 stages (including 1 overdue revision)
		if (hasVault) {
			const grammarLessons: Array<{
				title: string;
				level: string;
				status: KanbanStatus;
				tags: string[];
				revisionDueAt?: number;
				body: string;
			}> = [
				{
					title: 'Conditionals — Zero, First and Second',
					level: 'B1',
					status: 'not_started',
					tags: ['conditionals', 'clauses'],
					body: [
						'# Conditionals — Zero, First & Second',
						'',
						'| Type | Structure | Example |',
						'| --- | --- | --- |',
						'| Zero | If + present simple, present simple | If you heat water to 100°C, it boils. |',
						'| First | If + present simple, will + verb | If it rains tomorrow, we will study indoors. |',
						'| Second | If + past simple, would + verb | If I lived in Edinburgh, I would walk every morning. |'
					].join('\n')
				},
				{
					title: 'Listening and Reading with British Accent',
					level: 'B1',
					status: 'in_progress',
					tags: ['listening', 'british'],
					body: [
						'# Listening & Reading with British Accent',
						'',
						'Focus on connected speech, weak forms, and non-rhotic endings in spoken British English.',
						'',
						'- Shadow 5 minutes of **BBC 6 Minute English** aloud.',
						'- Notice linking /r/ in phrases such as *far away* and *more often*.',
						'- Highlight unfamiliar words here and press `Cmd/Ctrl+Shift+V` to Quick-Add them to Vocabulary.'
					].join('\n')
				},
				{
					title: 'Present Perfect vs Past Simple',
					level: 'B1',
					status: 'done',
					tags: ['tenses', 'verbs'],
					body: [
						'# Present Perfect vs Past Simple',
						'',
						'- **Present Perfect (`have/has + V3`):** life experience or unfinished time (*I have read three chapters today.*).',
						'- **Past Simple (`V2`):** finished past time (*I read three chapters yesterday.*).'
					].join('\n')
				},
				{
					title: 'Phrasal Verbs in Daily Speech',
					level: 'B2',
					status: 'to_revise',
					tags: ['phrasal-verbs', 'speaking'],
					revisionDueAt: now - 2 * MS_PER_DAY,
					body: [
						'# Phrasal Verbs in Daily Speech',
						'',
						'- **pick up:** learn naturally (*She picked up conversational Russian quickly.*)',
						'- **figure out:** understand or solve (*Let us figure out this nuance together.*)',
						'- **carry on:** continue without stopping (*Carry on reading even when one word is unfamiliar.*)'
					].join('\n')
				},
				{
					title: 'Articles — A, An, The and Zero Article',
					level: 'A2',
					status: 'revised',
					tags: ['articles', 'basics'],
					body: [
						'# Articles — A, An, The & Zero Article',
						'',
						'- Use **a / an** for the first mention of a singular countable noun.',
						'- Use **the** when both speaker and listener know the exact item.',
						'- Use **zero article** for plural or uncountable general statements (*Books expand perspective.*).'
					].join('\n')
				}
			];

			for (const lesson of grammarLessons) {
				const created = await this.vaultService.createDocument({
					languageSlug: 'english',
					docType: 'grammar',
					title: lesson.title,
					level: lesson.level,
					body: lesson.body
				});
				await this.grammarKanbanService.moveLesson(created.id, {
					status: lesson.status,
					tags: lesson.tags,
					...(lesson.revisionDueAt !== undefined ? { revisionDueAt: lesson.revisionDueAt } : {})
				});
			}

			// 2. Notes & Writing (Reading, Note, Essay, Thought)
			await this.vaultService.createDocument({
				languageSlug: 'english',
				docType: 'reading',
				title: 'A Morning Walk in Edinburgh',
				body: [
					'# A Morning Walk in Edinburgh',
					'',
					'Early mist drifted across the cobbled street as the bakery unlocked its wooden door. Finding a quiet corner seat beside the window felt like pure serendipity.',
					'',
					'With a warm cup of tea and a reliable notebook, she listened closely to the subtle nuance of local conversation before starting her day.',
					'',
					'> Tip: Highlight any word (such as **serendipity** or **nuance**) and press `Cmd/Ctrl+Shift+V` to Quick-Add it with its full sentence!'
				].join('\n')
			});
			await this.vaultService.createDocument({
				languageSlug: 'english',
				docType: 'note',
				title: 'Pronunciation Notes — Connected Speech',
				body: '# Connected Speech Notes\n\nWhen a word ends in a consonant sound and the next begins with a vowel, native speakers link them smoothly (*turn off* -> *tur-noff*).\n'
			});
			await this.vaultService.createDocument({
				languageSlug: 'english',
				docType: 'essay',
				title: 'Why Reading Daily Builds Vocabulary',
				body: '# Why Reading Daily Builds Vocabulary\n\nReading ten thoughtful pages every morning exposes you to real collocations far more naturally than isolated word lists.\n'
			});
			await this.vaultService.createDocument({
				languageSlug: 'english',
				docType: 'thought',
				title: 'Weekly Study Reflection',
				body: '# Weekly Study Reflection\n\nShort daily FSRS reviews paired with one reading passage keep momentum steady even on busy weekdays.\n'
			});
		}

		// 3. Classifications, Vocabulary Words (6) & Idioms (4) — auto-creating 10 FSRS Flashcards
		const dailyClass = await this.vocabularyService.createClassification({
			languageSlug: 'english',
			name: 'Daily Conversation',
			colorToken: 'sage'
		});
		const academicClass = await this.vocabularyService.createClassification({
			languageSlug: 'english',
			name: 'Academic',
			colorToken: 'cobalt'
		});
		const travelClass = await this.vocabularyService.createClassification({
			languageSlug: 'english',
			name: 'Travel',
			colorToken: 'peach'
		});
		const idiomClass = await this.vocabularyService.createClassification({
			languageSlug: 'english',
			name: 'Phrasal Expressions',
			colorToken: 'lavender'
		});

		const words = [
			{
				term: 'thoughtful',
				meaning: 'considerate; showing careful thinking',
				phonetic: '/ˈθɔːtfəl/',
				exampleSentence: 'Thank you for such a thoughtful note.',
				cefrLevel: 'B1',
				partOfSpeech: 'adjective',
				classificationId: dailyClass.id,
				tags: ['daily', 'character']
			},
			{
				term: 'reliable',
				meaning: 'consistently trustworthy and dependable',
				phonetic: '/rɪˈlaɪəbəl/',
				exampleSentence: 'A reliable daily routine beats occasional cramming.',
				cefrLevel: 'B1',
				partOfSpeech: 'adjective',
				classificationId: dailyClass.id,
				tags: ['daily', 'habits']
			},
			{
				term: 'serendipity',
				meaning: 'finding something valuable or pleasant by chance',
				phonetic: '/ˌserənˈdɪpəti/',
				exampleSentence: 'Discovering that quiet bookshop was pure serendipity.',
				cefrLevel: 'C1',
				partOfSpeech: 'noun',
				classificationId: travelClass.id,
				tags: ['reading', 'literary']
			},
			{
				term: 'nuance',
				meaning: 'a subtle distinction in meaning or expression',
				phonetic: '/ˈnjuːɑːns/',
				exampleSentence: 'Reading in context helps you feel the nuance between synonyms.',
				cefrLevel: 'B2',
				partOfSpeech: 'noun',
				classificationId: academicClass.id,
				tags: ['reading', 'academic']
			},
			{
				term: 'resilient',
				meaning: 'able to recover quickly from difficulties',
				phonetic: '/rɪˈzɪliənt/',
				exampleSentence: 'Resilient learners treat mistakes as feedback.',
				cefrLevel: 'B2',
				partOfSpeech: 'adjective',
				classificationId: academicClass.id,
				tags: ['mindset']
			},
			{
				term: 'eloquent',
				meaning: 'fluent, clear, and persuasive in speech or writing',
				phonetic: '/ˈeləkwənt/',
				exampleSentence: 'She gave an eloquent summary of the chapter.',
				cefrLevel: 'C1',
				partOfSpeech: 'adjective',
				classificationId: academicClass.id,
				tags: ['speaking']
			}
		];

		for (const w of words) {
			await this.vocabularyService.createItem({
				languageSlug: 'english',
				itemType: 'word',
				term: w.term,
				meaning: w.meaning,
				phonetic: w.phonetic,
				exampleSentence: w.exampleSentence,
				cefrLevel: w.cefrLevel,
				partOfSpeech: w.partOfSpeech,
				classificationId: w.classificationId,
				metadata: {},
				tags: w.tags,
				isFavorite: false,
				createFlashcard: true
			});
		}

		const idioms = [
			{
				term: 'break the ice',
				meaning: 'start a friendly conversation and reduce awkwardness',
				exampleSentence: 'He told a short story to break the ice at the meetup.',
				cefrLevel: 'B1',
				tags: ['idiom', 'conversation']
			},
			{
				term: 'a piece of cake',
				meaning: 'something very easy to accomplish',
				exampleSentence: 'After a week of practice, the listening quiz was a piece of cake.',
				cefrLevel: 'A2',
				tags: ['idiom', 'daily']
			},
			{
				term: 'hit the nail on the head',
				meaning: 'describe a situation or cause with exact accuracy',
				exampleSentence: 'You hit the nail on the head with that grammar explanation.',
				cefrLevel: 'B2',
				tags: ['idiom', 'precision']
			},
			{
				term: 'bite the bullet',
				meaning: 'face a difficult or unpleasant task with courage',
				exampleSentence: 'I decided to bite the bullet and speak only English for thirty minutes.',
				cefrLevel: 'B2',
				tags: ['idiom', 'mindset']
			}
		];

		for (const idiom of idioms) {
			await this.vocabularyService.createItem({
				languageSlug: 'english',
				itemType: 'idiom',
				term: idiom.term,
				meaning: idiom.meaning,
				exampleSentence: idiom.exampleSentence,
				cefrLevel: idiom.cefrLevel,
				classificationId: idiomClass.id,
				metadata: {},
				tags: idiom.tags,
				isFavorite: false,
				createFlashcard: true
			});
		}

		// 4. Tasks, Recurring Schedule & Study Event
		await this.calendarService.createTask({
			kind: 'task',
			languageSlug: 'english',
			title: 'Review 10 English FSRS flashcards',
			estimatedMinutes: 15,
			dueAt: now + 2 * 3_600_000,
			remindAt: now + 2 * 3_600_000,
			tags: ['flashcards']
		});
		await this.calendarService.createTask({
			kind: 'task',
			languageSlug: 'english',
			title: 'Listen to BBC 6 Minute English and shadow aloud',
			estimatedMinutes: 20,
			dueAt: now + MS_PER_DAY,
			tags: ['listening']
		});
		const completedTask = await this.calendarService.createTask({
			kind: 'task',
			languageSlug: 'english',
			title: 'Read "A Morning Walk in Edinburgh" and capture 2 words',
			estimatedMinutes: 15,
			dueAt: now - MS_PER_DAY,
			tags: ['reading']
		});
		await this.calendarService.updateTask(completedTask.id, { isCompleted: true }, now);

		await this.calendarService.createSchedule({
			kind: 'schedule',
			languageSlug: 'english',
			title: 'Morning English Reading & Flashcards',
			activityType: 'flashcards',
			frequency: 'weekly',
			daysOfWeek: [1, 3, 5],
			startTimeHhmm: '08:30',
			durationMinutes: 25,
			reminderEnabled: true
		});

		await this.calendarService.createEvent({
			kind: 'event',
			languageSlug: 'english',
			title: 'Listening Practice — BBC 6 Minute English',
			startsAt: now + 2 * MS_PER_DAY,
			durationMinutes: 30,
			notes: 'Focus on British connected speech and phrasal verbs.'
		});

		// 5. Resources Shelf (all 3 columns)
		await this.resourceService.createResource({
			languageSlug: 'english',
			category: 'youtube',
			title: 'BBC Learning English',
			url: 'https://www.youtube.com/@bbclearningenglish',
			tags: ['british', 'listening'],
			notes: '6 Minute English and clear pronunciation breakdowns.'
		});
		await this.resourceService.createResource({
			languageSlug: 'english',
			category: 'youtube',
			title: 'English with Lucy',
			url: 'https://www.youtube.com/@EnglishwithLucy',
			tags: ['pronunciation', 'idioms'],
			notes: 'Structured British vocabulary and natural expressions.'
		});
		await this.resourceService.createResource({
			languageSlug: 'english',
			category: 'tools',
			title: 'Cambridge Dictionary',
			url: 'https://dictionary.cambridge.org/',
			tags: ['dictionary', 'ipa'],
			notes: 'UK/US IPA transcriptions and CEFR level badges.'
		});
		await this.resourceService.createResource({
			languageSlug: 'english',
			category: 'tools',
			title: 'YouGlish (British English)',
			url: 'https://youglish.com/english',
			tags: ['audio', 'context'],
			notes: 'Hear real speakers pronounce any phrase in context.'
		});
		await this.resourceService.createResource({
			languageSlug: 'english',
			category: 'culture',
			title: 'The Guardian — The Long Read',
			url: 'https://www.theguardian.com/news/series/the-long-read',
			tags: ['reading', 'essays'],
			notes: 'Rich long-form articles for B2–C1 contextual reading.'
		});

		// 6. Overview Sticky Notes
		await this.resourceService.createStickyNote({
			languageSlug: 'english',
			title: 'Daily British Listening Goal',
			body: '15 min BBC podcast + 10 FSRS cards before lunch. Notice linking /r/ and weak forms.',
			colorToken: 'peach',
			isPinned: true
		});
		await this.resourceService.createStickyNote({
			languageSlug: 'english',
			title: 'Idioms to Use This Week',
			body: '1) break the ice\n2) a piece of cake\n3) hit the nail on the head\n4) bite the bullet',
			colorToken: 'sage',
			isPinned: false
		});

		await this.settings.upsertGlobalValues([[DEFAULT_ENGLISH_SEED_KEY, 'true']]);
		return { seeded: true };
	}

	/**
	 * Explicit local-only personal seed for Müslüm's Russian workspace, extracted verbatim
	 * from visual reference PNGs (3.png, 4.png, 8.png, 9.png). Never auto-run for fresh third-party installs.
	 */
	async seedPersonalRussian(
		options: { defaultVaultPath?: string; watch?: boolean } = {}
	): Promise<{ seeded: boolean }> {
		const stored = await this.settings.getGlobalValues([PERSONAL_RUSSIAN_SEED_KEY]);
		const existingRussian = await this.languageService.findBySlug('russian');
		if (stored.get(PERSONAL_RUSSIAN_SEED_KEY) === 'true' && existingRussian) {
			return { seeded: false };
		}

		const hasVault = await this.#ensureAccessibleVault(options.defaultVaultPath, options.watch ?? false);

		if (!existingRussian) {
			await this.languageService.create(
				{
					slug: 'russian',
					name: 'Russian',
					nativeName: 'Русский',
					flagCode: 'RU',
					coverImageUrl: 'preset:rose',
					cefrLevel: 'A1',
					dictionaryUrl: 'https://context.reverso.net/translation/',
					speechLang: 'ru-RU',
					vocabSchemaJson: '[]'
				},
				{ skipStarterLessons: true }
			);
		}

		const now = Date.now();

		// 1. All 9 Russian Grammar Kanban lessons verbatim from 3.png, 4.png, 8.png, 9.png
		if (hasVault) {
			const existingDocs = await this.vaultService.listDocuments({ languageSlug: 'russian', docTypes: ['grammar'] });
			if (existingDocs.length === 0) {
				const alphabetBody = [
					'# الأبجدية الروسية — Русский алфавит',
					'',
					'تتكون اللغة الروسية من **33 حرفاً** و**42 صوتاً**، وتُقرأ وتُكتب دائماً بالحروف السيريلية المطبوعة الواضحة.',
					'',
					'## الدرس ٢ — المقطع (Слог) ونطق الحروف المتحركة',
					'',
					'| الحرف | النطق بالعربية | النطق الصوتي |',
					'| --- | --- | --- |',
					'| А а | أ (مفتوحة) | [a] |',
					'| О о | أو (مع النبرة) / أ (بدون نبرة) | [o] / [a] |',
					'| У у | أو (مضمومة) | [u] |',
					'| Э э | إيه | [ɛ] |',
					'| Ы ы | إيه عميقة من الحلق | [ɨ] |',
					'| Я я | يا | [ja] |',
					'| Е е | يي | [je] |',
					'| Ё ё | يو (دائماً عليها النبرة) | [jo] |',
					'| Ю ю | يو | [ju] |',
					'| И и | إي | [i] |',
					'',
					'## النبرة | Ударение',
					'',
					'النبرة في اللغة الروسية تغيّر نطق الحرف **О** ومعنى الكلمة أحياناً:',
					'',
					'- **молокó** (حليب / milk) — النبرة على المقطع الأخير فتُنطق *مالاكو*.',
					'- **замо́к** (قفل / lock) مقابل **за́мок** (قلعة / castle).',
					'- **де́рево** (شجرة / tree) — النبرة على الحرف الأول.',
					'',
					'## محاور المراجعة القادمة (من ملاحظات الدرس)',
					'',
					'- الأصوات (Фонетика)',
					'- الحروف المهموسة والمجهورة (Глухие и звонкие согласные)',
					'- نطق الحروف المتحركة المركبة',
					'- تعبيرات شائعة (Idioms)',
					'',
					'> ملاحظة: ظلل أي كلمة روسية هنا مثل **молоко** أو **дерево** واضغط `Cmd/Ctrl+Shift+V` لإضافتها فوراً إلى قاعدة المفردات.'
				].join('\n');

				const lessons: Array<{ title: string; status: KanbanStatus; tags: string[]; body: string }> = [
					{
						title: 'ظبط الأبجدية الروسية',
						status: 'in_progress',
						tags: ['alphabet', 'pronunciation', 'A1'],
						body: alphabetBody
					},
					{
						title: 'تصريف الأفعال',
						status: 'not_started',
						tags: ['verbs', 'conjugation'],
						body: '# تصريف الأفعال — Спряжение глаголов\n\nالمجموعة الأولى (-ать / -ять) والمجموعة الثانية (-ить) مع أمثلة عملية مثل **говорить** و**читать**.\n'
					},
					{
						title: 'حالات الأسماء',
						status: 'not_started',
						tags: ['cases', 'nouns'],
						body: '# حالات الأسماء — Падежи\n\nالحالات الست في اللغة الروسية: الاسمية، المضاف إليه، المجرور، المفعول به، الآلية، وحالة الجر.\n'
					},
					{
						title: 'الأجناس النحوية',
						status: 'not_started',
						tags: ['gender', 'nouns'],
						body: '# الأجناس النحوية — Род существительных\n\n- مذكر (Мужской род): ينتهي بحرف ساكن مثل **дом**.\n- مؤنث (Женский род): ينتهي بـ **-а / -я** مثل **книга**.\n- محايد (Средний род): ينتهي بـ **-о / -е** مثل **молоко** و**дерево**.\n'
					},
					{
						title: 'الصفات و اتفاقها مع الأسماء',
						status: 'not_started',
						tags: ['adjectives', 'agreement'],
						body: '# الصفات واتفاقها مع الأسماء — Прилагательные\n\nتتبع الصفة جنس وعدد وحالة الاسم الذي تصفه (مثل: **новый дом**، **новая книга**، **новое слово**).\n'
					},
					{
						title: 'الأعداد',
						status: 'not_started',
						tags: ['numbers', 'basics'],
						body: '# الأعداد — Числительные\n\nالأعداد من 1 إلى 100 وقواعد توافق الاسم بعد 1، 2–4، و5 فما فوق.\n'
					},
					{
						title: 'الجمل البسيطة وبناء الجمل',
						status: 'not_started',
						tags: ['sentences', 'syntax'],
						body: '# الجمل البسيطة وبناء الجمل — Простые предложения\n\nترتيب الكلمات المرن في الروسية وبناء الجملة الاسمية في المضارع بدون فعل الكينونة.\n'
					},
					{
						title: 'حروف الجر وإستخداماتها',
						status: 'not_started',
						tags: ['prepositions', 'cases'],
						body: '# حروف الجر واستخداماتها — Предлоги\n\nأهم حروف الجر (**в**, **на**, **с**, **у**, **из**, **к**) والحالة الإعرابية المرتبطة بكل حرف.\n'
					},
					{
						title: 'الفعل المبني للمجهول',
						status: 'not_started',
						tags: ['passive', 'verbs'],
						body: '# الفعل المبني للمجهول — Страдательный залог\n\nصياغة المبني للمجهول باستخدام اللاحقة **-ся** أو اسم المفعول المختصر.\n'
					},
					{
						title: 'شتائم وعبارات الشارع — Slang & Insults',
						status: 'not_started',
						tags: ['slang', 'insults', 'culture'],
						body: [
							'# شتائم وعبارات الشارع — Slang & Insults',
							'',
							'ملاحظات حول العبارات العامية الحادة والشتائم التي تسمعها في الأفلام أو الشارع الروسي مع تحذير مستوى الأدب حتى تفهمها دون استخدامها خطأً.',
							'',
							'| العبارة | المعنى الحرفي | المعنى المقصود | مستوى الاستخدام |',
							'| --- | --- | --- | --- |',
							'| Блин! | فطيرة (بانكيك) | يا إلهي! / تباً (مخففة) | شائعة وغير نابية |',
							'| Дура́к | أحمق | غبي / أحمق | غير رسمي — تجنّبها مع الغرباء |',
							'| Хватит! | يكفي! | توقّف عن هذا! | مباشر / حازم |'
						].join('\n')
					}
				];

				for (const lesson of lessons) {
					const created = await this.vaultService.createDocument({
						languageSlug: 'russian',
						docType: 'grammar',
						title: lesson.title,
						level: 'A1',
						body: lesson.body
					});
					await this.grammarKanbanService.moveLesson(created.id, {
						status: lesson.status,
						tags: lesson.tags
					});
				}
			}

			// 2. Starter Russian Notes & Writing files
			const existingNotes = await this.vaultService.listDocuments({
				languageSlug: 'russian',
				docTypes: ['reading', 'essay', 'thought', 'note']
			});
			if (existingNotes.length === 0) {
				await this.vaultService.createDocument({
					languageSlug: 'russian',
					docType: 'reading',
					title: 'قصة قصيرة — صباحي في موسكو',
					body: [
						'# صباحي في موسكو — Моё утро',
						'',
						'Сегодня прекрасное утро. Я пью горячее молоко и читаю книгу о русском языке.',
						'',
						'Потом я иду в парк, где стоит большое зелёное дерево. Мне нравится говорить по-русски каждый день.'
					].join('\n')
				});
				await this.vaultService.createDocument({
					languageSlug: 'russian',
					docType: 'essay',
					title: 'عن نفسي — О себе',
					body: '# О себе\n\nПривет! Я изучаю русский язык. Каждый день я повторяю новые слова и грамматику.\n'
				});
				await this.vaultService.createDocument({
					languageSlug: 'russian',
					docType: 'thought',
					title: 'ملاحظات سريعة — Russian Study Log',
					body: '# Russian Study Log\n\nStarted 1/10/2024. Focusing first on mastering Cyrillic letter sounds and word stress (Ударение).\n'
				});
			}
		}

		// 3. Classifications, Vocabulary & Idioms (idempotent check)
		const existingVocab = await this.vocabularyService.listForLanguage('russian');
		if (existingVocab.items.length === 0) {
			const foodClass = await this.vocabularyService.createClassification({
				languageSlug: 'russian',
				name: 'طعام وشراب — Food',
				colorToken: 'rose'
			});
			const verbClass = await this.vocabularyService.createClassification({
				languageSlug: 'russian',
				name: 'أفعال — Verbs',
				colorToken: 'cobalt'
			});
			const basicsClass = await this.vocabularyService.createClassification({
				languageSlug: 'russian',
				name: 'أساسيات — Basics',
				colorToken: 'sage'
			});
			const exprClass = await this.vocabularyService.createClassification({
				languageSlug: 'russian',
				name: 'تعبيرات — Expressions',
				colorToken: 'peach'
			});

			const ruWords: Array<{
				term: string;
				meaning: string;
				phonetic: string;
				exampleSentence: string;
				exampleTranslation: string;
				classificationId: string;
				metadata: Record<string, string>;
				tags: string[];
			}> = [
				{
					term: 'молоко',
					meaning: 'milk / حليب',
					phonetic: 'malakó',
					exampleSentence: 'Я пью свежее молоко утром.',
					exampleTranslation: 'I drink fresh milk in the morning.',
					classificationId: foodClass.id,
					metadata: { stress: 'молокó', gender: 'neuter' },
					tags: ['food', 'stress']
				},
				{
					term: 'замо́к',
					meaning: 'lock / قفل',
					phonetic: 'zamók',
					exampleSentence: 'Ключ открывает старый замо́к.',
					exampleTranslation: 'The key opens the old lock.',
					classificationId: basicsClass.id,
					metadata: { stress: 'замо́к', gender: 'masculine' },
					tags: ['stress', 'minimal-pair']
				},
				{
					term: 'за́мок',
					meaning: 'castle / قلعة',
					phonetic: 'zámak',
					exampleSentence: 'На горе стоит красивый за́мок.',
					exampleTranslation: 'A beautiful castle stands on the hill.',
					classificationId: basicsClass.id,
					metadata: { stress: 'за́мок', gender: 'masculine' },
					tags: ['stress', 'minimal-pair']
				},
				{
					term: 'де́рево',
					meaning: 'tree / شجرة',
					phonetic: 'dyériva',
					exampleSentence: 'В парке растёт высокое де́рево.',
					exampleTranslation: 'A tall tree grows in the park.',
					classificationId: basicsClass.id,
					metadata: { stress: 'де́рево', gender: 'neuter' },
					tags: ['nature', 'A1']
				},
				{
					term: 'говори́ть',
					meaning: 'to speak / يتكلم',
					phonetic: 'gavarítʹ',
					exampleSentence: 'Я хочу свободно говори́ть по-русски.',
					exampleTranslation: 'I want to speak Russian fluently.',
					classificationId: verbClass.id,
					metadata: { stress: 'говори́ть', aspect: 'imperfective' },
					tags: ['verb', 'A1']
				},
				{
					term: 'сего́дня',
					meaning: 'today / اليوم',
					phonetic: 'sivódnya',
					exampleSentence: 'Сего́дня мы изучаем русский алфавит.',
					exampleTranslation: 'Today we are studying the Russian alphabet.',
					classificationId: basicsClass.id,
					metadata: { stress: 'сего́дня' },
					tags: ['time', 'A1']
				}
			];

			for (const w of ruWords) {
				await this.vocabularyService.createItem({
					languageSlug: 'russian',
					itemType: 'word',
					term: w.term,
					meaning: w.meaning,
					phonetic: w.phonetic,
					exampleSentence: w.exampleSentence,
					exampleTranslation: w.exampleTranslation,
					cefrLevel: 'A1',
					classificationId: w.classificationId,
					metadata: w.metadata,
					tags: w.tags,
					isFavorite: false,
					createFlashcard: true
				});
			}

			const ruIdioms = [
				{
					term: 'ни пуха ни пера',
					meaning: 'break a leg / بالتوفيق',
					exampleSentence: 'У тебя завтра экзамен? Ни пуха ни пера!',
					tags: ['idiom', 'luck']
				},
				{
					term: 'дело в шляпе',
					meaning: 'it is in the bag / الأمر مضمون',
					exampleSentence: 'Мы всё подготовили — дело в шляпе.',
					tags: ['idiom', 'daily']
				},
				{
					term: 'как рыба в воде',
					meaning: 'like a fish in water / مرتاح تماماً',
					exampleSentence: 'В этом языке он чувствует себя как рыба в воде.',
					tags: ['idiom']
				},
				{
					term: 'золотые руки',
					meaning: 'golden hands (very skilled) / يداه من ذهب',
					exampleSentence: 'У этого мастера золотые руки.',
					tags: ['idiom']
				}
			];

			for (const idiom of ruIdioms) {
				await this.vocabularyService.createItem({
					languageSlug: 'russian',
					itemType: 'idiom',
					term: idiom.term,
					meaning: idiom.meaning,
					exampleSentence: idiom.exampleSentence,
					cefrLevel: 'A2',
					classificationId: exprClass.id,
					metadata: {},
					tags: idiom.tags,
					isFavorite: false,
					createFlashcard: true
				});
			}
		}

		// 4. Exact Resources from 4.png
		const existingResources = await this.resourceService.listResources('russian');
		if (existingResources.length === 0) {
			await this.resourceService.createResource({
				languageSlug: 'russian',
				category: 'youtube',
				title: 'تعلم الروسية مع محمود عبد الوهاب كورس المبتدئين',
				url: 'https://www.youtube.com/results?search_query=%D8%AA%D8%B9%D9%84%D9%85+%D8%A7%D9%84%D8%B1%D9%88%D8%B3%D9%8A%D8%A9+%D9%85%D8%B9+%D9%85%D8%AD%D9%85%D9%88%D8%AF+%D8%B9%D8%A8%D8%AF+%D8%A7%D9%84%D9%88%D9%87%D8%A7%D8%A8',
				tags: ['Russian Grammar', 'beginner'],
				notes: 'Arabic-Russian beginner course (from Notion YouTube shelf).'
			});
			await this.resourceService.createResource({
				languageSlug: 'russian',
				category: 'tools',
				title: 'Tim Seeger — Russian Reading: Russian Texts for Beginners',
				url: 'https://www.google.com/search?q=Tim+Seeger+Russian+Reading+Russian+Texts+for+Beginners',
				tags: ['reading', 'A1'],
				notes: 'Graded beginner Russian reading texts.'
			});
			await this.resourceService.createResource({
				languageSlug: 'russian',
				category: 'tools',
				title: 'Russian Duolingo',
				url: 'https://www.duolingo.com/course/ru/en/Learn-Russian',
				tags: ['practice', 'daily'],
				notes: 'Daily Cyrillic and sentence drill supplement.'
			});
			await this.resourceService.createResource({
				languageSlug: 'russian',
				category: 'tools',
				title: 'Reverso Context (Russian)',
				url: 'https://context.reverso.net/translation/',
				tags: ['dictionary', 'context'],
				notes: 'Primary bilingual dictionary pinned on Russian workspace.'
			});
			await this.resourceService.createResource({
				languageSlug: 'russian',
				category: 'culture',
				title: 'Russian Short Stories & Culture',
				url: 'https://www.russianforfree.com/texts.php',
				tags: ['culture', 'stories'],
				notes: 'Short Russian texts with audio for immersion.'
			});
		}

		// 5. Pinned Sticky Note from 4.png discussion ("start at 1/10/2024")
		const existingStickies = await this.resourceService.listStickyNotes('russian');
		if (existingStickies.length === 0) {
			await this.resourceService.createStickyNote({
				languageSlug: 'russian',
				title: 'Russian Journey',
				body: 'Start date: 1/10/2024\nCurrent focus: ظبط الأبجدية الروسية والنبرة (Ударение).',
				colorToken: 'rose',
				isPinned: true
			});
		}

		// 6. Study Task & Recurring Schedule
		const existingCal = await this.calendarService.getOverview('russian');
		if (existingCal.tasks.length === 0) {
			await this.calendarService.createTask({
				kind: 'task',
				languageSlug: 'russian',
				title: 'مراجعة درس الأبجدية الروسية والنبرة',
				estimatedMinutes: 25,
				dueAt: now + 3 * 3_600_000,
				remindAt: now + 3 * 3_600_000,
				tags: ['alphabet', 'grammar']
			});
		}
		if (existingCal.schedules.length === 0) {
			await this.calendarService.createSchedule({
				kind: 'schedule',
				languageSlug: 'russian',
				title: 'Russian Grammar & FSRS Review',
				activityType: 'grammar',
				frequency: 'weekly',
				daysOfWeek: [2, 4, 6],
				startTimeHhmm: '19:00',
				durationMinutes: 30,
				reminderEnabled: true
			});
		}

		await this.settings.upsertGlobalValues([[PERSONAL_RUSSIAN_SEED_KEY, 'true']]);
		return { seeded: true };
	}

	/** Idempotently ensures every existing language has Alphabet & Pronunciation + Slang & Insults starter lessons. */
	async ensureStarterLessonsForAllLanguages(): Promise<void> {
		const langs = await this.languageService.list({ includeArchived: true });
		for (const lang of langs) {
			await this.vaultService.provisionStarterGrammarLessons(lang);
		}
	}
}
