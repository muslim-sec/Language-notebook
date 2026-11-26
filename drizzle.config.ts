import { defineConfig } from 'drizzle-kit';

export default defineConfig({
	dialect: 'sqlite',
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle/migrations',
	dbCredentials: {
		url: process.env.LANGUAGE_NOTEBOOK_DB_PATH ?? './data/language-notebook.db'
	}
});
