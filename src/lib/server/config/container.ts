import { DatabaseClient } from '$lib/server/db/client';
import { LanguageRepository } from '$lib/server/repositories/LanguageRepository';
import { SettingsRepository } from '$lib/server/repositories/SettingsRepository';
import { LanguageService } from '$lib/server/services/LanguageService';
import { SettingsService } from '$lib/server/services/SettingsService';

/** Single composition root binding repositories and services to one database instance. */
export class ApplicationContainer {
	readonly database: DatabaseClient;
	readonly languageRepository: LanguageRepository;
	readonly settingsRepository: SettingsRepository;
	readonly languageService: LanguageService;
	readonly settingsService: SettingsService;

	constructor(database = new DatabaseClient()) {
		this.database = database;
		this.languageRepository = new LanguageRepository(database);
		this.settingsRepository = new SettingsRepository(database);
		this.languageService = new LanguageService(this.languageRepository);
		this.settingsService = new SettingsService(this.settingsRepository, this.languageRepository);
	}

	async initialize(): Promise<void> {
		await this.database.initialize();
	}
}

let container: ApplicationContainer | undefined;

export async function getContainer(): Promise<ApplicationContainer> {
	container ??= new ApplicationContainer();
	await container.initialize();
	return container;
}
