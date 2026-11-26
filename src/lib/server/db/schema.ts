import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const languages = sqliteTable('languages', {
	id: text('id').primaryKey(),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	nativeName: text('native_name').notNull().default(''),
	cefrLevel: text('cefr_level').notNull().default('A1'),
	speechLang: text('speech_lang').notNull().default('en-US'),
	isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
	createdAt: integer('created_at').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export const appSettings = sqliteTable('app_settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedAt: integer('updated_at').notNull()
});
