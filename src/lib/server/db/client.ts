import { DatabaseSync } from 'node:sqlite';
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

type AppliedMigration = { id: string };

/** Owns the SQLite connection and the only migration entry point. */
export class DatabaseClient {
	readonly #path: string;
	#database: DatabaseSync | undefined;

	constructor(path = process.env.LANGUAGE_NOTEBOOK_DB_PATH ?? join(process.cwd(), 'data', 'language-notebook.db')) {
		this.#path = path;
	}

	get connection(): DatabaseSync {
		if (!this.#database) throw new Error('DatabaseClient has not been initialized.');
		return this.#database;
	}

	async initialize(): Promise<void> {
		if (this.#database) return;
		await mkdir(dirname(this.#path), { recursive: true });
		this.#database = new DatabaseSync(this.#path);
		this.connection.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
		this.connection.exec('CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);');
		await this.#applyMigrations();
	}

	async #applyMigrations(): Promise<void> {
		const migrationsDirectory = join(process.cwd(), 'drizzle', 'migrations');
		const files = (await readdir(migrationsDirectory)).filter((file) => file.endsWith('.sql')).sort();
		const rows = this.connection.prepare('SELECT id FROM _migrations').all() as AppliedMigration[];
		const applied = new Set(rows.map(({ id }) => id));
		const pending = files.filter((file) => !applied.has(file));
		if (!pending.length) return;

		try {
			await copyFile(this.#path, `${this.#path}.bak-${Date.now()}`);
		} catch (error: unknown) {
			if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error;
		}

		for (const file of pending) {
			const sql = await import('node:fs/promises').then(({ readFile }) => readFile(join(migrationsDirectory, file), 'utf8'));
			this.connection.exec('BEGIN IMMEDIATE;');
			try {
				this.connection.exec(sql);
				this.connection.prepare('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)').run(file, Date.now());
				this.connection.exec('COMMIT;');
			} catch (error) {
				this.connection.exec('ROLLBACK;');
				throw error;
			}
		}
	}

	close(): void {
		this.#database?.close();
		this.#database = undefined;
	}
}
