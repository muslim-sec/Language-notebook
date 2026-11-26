import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseClient } from '../src/lib/server/db/client';

let directory: string | undefined;

afterEach(async () => {
	if (directory) await rm(directory, { recursive: true, force: true });
	directory = undefined;
});

describe('DatabaseClient', () => {
	it('applies the foundation migration with FTS5 enabled', async () => {
		directory = await mkdtemp(join(tmpdir(), 'language-notebook-'));
		const database = new DatabaseClient(join(directory, 'notebook.db'));
		await database.initialize();

		const table = database.connection.prepare("SELECT name FROM sqlite_master WHERE name = 'languages'").get() as { name: string };
		expect(table.name).toBe('languages');
		database.connection.prepare("INSERT INTO vault_fts (doc_id, language_slug, title, tags, body) VALUES (?, ?, ?, ?, ?)")
			.run('lesson-1', 'russian', 'Алфавит', 'alphabet', 'Русский язык');
		expect(database.connection.prepare("SELECT count(*) AS count FROM vault_fts WHERE vault_fts MATCH 'Русский'").get()).toEqual({ count: 1 });
		database.close();
	});
});
