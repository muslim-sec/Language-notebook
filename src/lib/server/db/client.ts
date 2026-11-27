import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { drizzle, type SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy';
import { schema } from './schema';

type AppliedMigration = { id: string };
type ProxyMethod = 'run' | 'all' | 'values' | 'get';

function normalizeParam(value: unknown): SQLInputValue {
	if (value === undefined || value === null) return null;
	if (typeof value === 'boolean') return value ? 1 : 0;
	if (value instanceof Date) return value.getTime();
	if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint' || value instanceof Uint8Array) {
		return value;
	}
	return String(value);
}

/** Owns the SQLite connection, Drizzle ORM proxy over node:sqlite, and the single migration entry point. */
export class DatabaseClient {
	readonly #path: string;
	readonly #migrationsDir: string;
	#database: DatabaseSync | undefined;
	#orm: SqliteRemoteDatabase<typeof schema> | undefined;

	constructor(
		path = process.env.LANGUAGE_NOTEBOOK_DB_PATH ?? join(process.cwd(), 'data', 'language-notebook.db'),
		migrationsDir = join(process.cwd(), 'drizzle', 'migrations')
	) {
		this.#path = path;
		this.#migrationsDir = migrationsDir;
	}

	get dbPath(): string {
		return this.#path;
	}

	get connection(): DatabaseSync {
		if (!this.#database) throw new Error('DatabaseClient has not been initialized.');
		return this.#database;
	}

	get orm(): SqliteRemoteDatabase<typeof schema> {
		if (!this.#orm) throw new Error('DatabaseClient has not been initialized.');
		return this.#orm;
	}

	async initialize(): Promise<void> {
		if (this.#database) return;
		await mkdir(dirname(this.#path), { recursive: true });
		this.#database = new DatabaseSync(this.#path);
		this.connection.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
		this.connection.exec('CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);');
		await this.#applyMigrations();
		this.#orm = drizzle(
			async (sqlText, params, method) => this.#executeProxyQuery(sqlText, params, method),
			async (queries) => {
				this.connection.exec('BEGIN IMMEDIATE;');
				try {
					const results = queries.map(({ sql, params, method }) => this.#executeProxyQuery(sql, params, method));
					this.connection.exec('COMMIT;');
					return results;
				} catch (error) {
					this.connection.exec('ROLLBACK;');
					throw error;
				}
			},
			{ schema }
		);
	}

	#executeProxyQuery(sqlText: string, params: unknown[], method: ProxyMethod): { rows: unknown[] } {
		const statement = this.connection.prepare(sqlText);
		const boundParams = params.map(normalizeParam);
		if (method === 'run') {
			statement.run(...boundParams);
			return { rows: [] };
		}
		statement.setReturnArrays(true);
		if (method === 'get') {
			const row = statement.get(...boundParams);
			// Drizzle sqlite-proxy mapGetResult expects the row tuple directly (or undefined when missing).
			return { rows: row as unknown as unknown[] };
		}
		return { rows: statement.all(...boundParams) as unknown as unknown[] };
	}

	async #applyMigrations(): Promise<void> {
		const files = (await readdir(this.#migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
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
			const sqlText = await readFile(join(this.#migrationsDir, file), 'utf8');
			this.connection.exec('BEGIN IMMEDIATE;');
			try {
				this.connection.exec(sqlText);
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
		this.#orm = undefined;
	}
}
