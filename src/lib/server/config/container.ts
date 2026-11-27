import { DatabaseClient } from '$lib/server/db/client';
import { BackupRepository } from '$lib/server/repositories/BackupRepository';
import { CalendarRepository } from '$lib/server/repositories/CalendarRepository';
import { FlashcardRepository } from '$lib/server/repositories/FlashcardRepository';
import { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import { ResourceRepository } from '$lib/server/repositories/ResourceRepository';
import { SearchRepository } from '$lib/server/repositories/SearchRepository';
import { SettingsRepository } from '$lib/server/repositories/SettingsRepository';
import { VaultDocumentRepository } from '$lib/server/repositories/VaultDocumentRepository';
import { VocabularyRepository } from '$lib/server/repositories/VocabularyRepository';
import { BackupService } from '$lib/server/services/BackupService';
import { CalendarService } from '$lib/server/services/CalendarService';
import { FsrsService } from '$lib/server/services/FsrsService';
import { GrammarKanbanService } from '$lib/server/services/GrammarKanbanService';
import { LanguageService } from '$lib/server/services/LanguageService';
import { ResourceService } from '$lib/server/services/ResourceService';
import { SearchService } from '$lib/server/services/SearchService';
import { SettingsService } from '$lib/server/services/SettingsService';
import { StarterSeedService } from '$lib/server/services/StarterSeedService';
import { VaultEventBus } from '$lib/server/services/VaultEventBus';
import { VaultService } from '$lib/server/services/VaultService';
import { VocabularyService } from '$lib/server/services/VocabularyService';
import { ObsidianVaultAdapter } from '$lib/server/storage/ObsidianVaultAdapter';

/** Single composition root binding repositories, vault adapters, and services to one database instance. */
export class ApplicationContainer {
	readonly database: DatabaseClient;
	readonly languageRepository: LanguageRepository;
	readonly settingsRepository: SettingsRepository;
	readonly vaultDocumentRepository: VaultDocumentRepository;
	readonly vocabularyRepository: VocabularyRepository;
	readonly flashcardRepository: FlashcardRepository;
	readonly searchRepository: SearchRepository;
	readonly calendarRepository: CalendarRepository;
	readonly resourceRepository: ResourceRepository;
	readonly backupRepository: BackupRepository;
	readonly obsidianVaultAdapter: ObsidianVaultAdapter;
	readonly vaultEventBus: VaultEventBus;
	readonly vaultService: VaultService;
	readonly grammarKanbanService: GrammarKanbanService;
	readonly vocabularyService: VocabularyService;
	readonly fsrsService: FsrsService;
	readonly searchService: SearchService;
	readonly calendarService: CalendarService;
	readonly resourceService: ResourceService;
	readonly backupService: BackupService;
	readonly languageService: LanguageService;
	readonly settingsService: SettingsService;
	readonly starterSeedService: StarterSeedService;

	#initialized = false;

	constructor(database = new DatabaseClient(), adapter = new ObsidianVaultAdapter()) {
		this.database = database;
		this.obsidianVaultAdapter = adapter;
		this.vaultEventBus = new VaultEventBus();
		this.languageRepository = new LanguageRepository(database);
		this.settingsRepository = new SettingsRepository(database);
		this.vaultDocumentRepository = new VaultDocumentRepository(database);
		this.vocabularyRepository = new VocabularyRepository(database);
		this.flashcardRepository = new FlashcardRepository(database);
		this.searchRepository = new SearchRepository(database);
		this.calendarRepository = new CalendarRepository(database);
		this.resourceRepository = new ResourceRepository(database);
		this.backupRepository = new BackupRepository(database);
		this.vaultService = new VaultService(
			this.obsidianVaultAdapter,
			this.vaultDocumentRepository,
			this.languageRepository,
			this.settingsRepository,
			this.vaultEventBus
		);
		this.grammarKanbanService = new GrammarKanbanService(
			this.vaultDocumentRepository,
			this.languageRepository,
			this.obsidianVaultAdapter,
			this.vaultEventBus
		);
		this.vocabularyService = new VocabularyService(
			this.vocabularyRepository,
			this.languageRepository,
			this.obsidianVaultAdapter
		);
		this.fsrsService = new FsrsService(this.flashcardRepository, this.languageRepository);
		this.searchService = new SearchService(this.searchRepository);
		this.calendarService = new CalendarService(this.calendarRepository, this.languageRepository);
		this.resourceService = new ResourceService(this.resourceRepository, this.languageRepository);
		this.backupService = new BackupService(this.backupRepository, this.vaultService);
		this.languageService = new LanguageService(this.languageRepository, this.vaultService);
		this.settingsService = new SettingsService(this.settingsRepository, this.languageRepository);
		this.starterSeedService = new StarterSeedService(
			this.settingsRepository,
			this.obsidianVaultAdapter,
			this.vaultService,
			this.languageService,
			this.grammarKanbanService,
			this.vocabularyService,
			this.calendarService,
			this.resourceService
		);
	}

	async initialize(
		options: { watchVault?: boolean; seedDefaultEnglish?: boolean; defaultVaultPath?: string } = {
			watchVault: true,
			seedDefaultEnglish: false
		}
	): Promise<void> {
		if (this.#initialized) return;
		await this.database.initialize();
		await this.vaultService.initializeFromSettings({ watch: options.watchVault ?? true });
		if (options.seedDefaultEnglish) {
			await this.starterSeedService.seedDefaultEnglishIfEmpty({
				defaultVaultPath: options.defaultVaultPath,
				watch: options.watchVault ?? true
			});
		}
		this.#initialized = true;
	}

	async dispose(): Promise<void> {
		await this.vaultService.dispose();
		this.database.close();
		this.#initialized = false;
	}
}

let container: ApplicationContainer | undefined;

export async function getContainer(): Promise<ApplicationContainer> {
	container ??= new ApplicationContainer();
	const shouldSeed = process.env.LANGUAGE_NOTEBOOK_DISABLE_DEFAULT_SEED !== 'true';
	await container.initialize({ watchVault: true, seedDefaultEnglish: shouldSeed });
	return container;
}
