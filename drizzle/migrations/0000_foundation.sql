CREATE TABLE IF NOT EXISTS languages (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  native_name TEXT NOT NULL DEFAULT '',
  cefr_level TEXT NOT NULL DEFAULT 'A1',
  speech_lang TEXT NOT NULL DEFAULT 'en-US',
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS vault_fts USING fts5(
  doc_id UNINDEXED,
  language_slug UNINDEXED,
  title,
  tags,
  body,
  tokenize = 'unicode61 remove_diacritics 0'
);
