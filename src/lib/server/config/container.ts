import { DatabaseClient } from '$lib/server/db/client';

/** The single composition root. Services are added here as vertical slices land. */
export class ApplicationContainer {
	readonly database: DatabaseClient;

	constructor(database = new DatabaseClient()) {
		this.database = database;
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
