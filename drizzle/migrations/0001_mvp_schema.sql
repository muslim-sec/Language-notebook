-- Non-destructive forward migration completing the MVP v1 SQLite schema.
-- Preserves all existing rows created under 0000_foundation.sql.

ALTER TABLE languages ADD COLUMN flag_code TEXT NOT NULL DEFAULT '';
ALTER TABLE languages ADD COLUMN cover_image_url TEXT;
ALTER TABLE languages ADD COLUMN dictionary_url TEXT;
ALTER TABLE languages ADD COLUMN vocab_schema_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS language_display_settings (
  language_id TEXT PRIMARY KEY REFERENCES languages(id) ON DELETE CASCADE,
  font_family TEXT,
  font_size_px INTEGER,
  font_weight INTEGER,
  line_height TEXT,
  text_direction TEXT NOT NULL DEFAULT 'auto',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS classifications (
  id TEXT PRIMARY KEY,
  language_id TEXT NOT NULL REFERENCES languages(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color_token TEXT NOT NULL DEFAULT 'sage',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_classifications_language_name
  ON classifications(language_id, name);

CREATE TABLE IF NOT EXISTS vault_documents (
  id TEXT PRIMARY KEY,
  language_id TEXT REFERENCES languages(id) ON DELETE CASCADE,
  relative_path TEXT NOT NULL UNIQUE,
  doc_type TEXT NOT NULL,
  title TEXT NOT NULL,
  level TEXT,
  kanban_status TEXT NOT NULL DEFAULT 'not_started',
  kanban_order INTEGER NOT NULL DEFAULT 0,
  tags_json TEXT NOT NULL DEFAULT '[]',
  revision_due_at INTEGER,
  last_revised_at INTEGER,
  is_locked INTEGER NOT NULL DEFAULT 0,
  content_sha256 TEXT NOT NULL,
  file_mtime_ms INTEGER NOT NULL,
  indexed_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vault_docs_lang_status
  ON vault_documents(language_id, doc_type, kanban_status);

CREATE TABLE IF NOT EXISTS vocabulary_items (
  id TEXT PRIMARY KEY,
  language_id TEXT NOT NULL REFERENCES languages(id) ON DELETE CASCADE,
  classification_id TEXT REFERENCES classifications(id) ON DELETE SET NULL,
  item_type TEXT NOT NULL DEFAULT 'word',
  term TEXT NOT NULL,
  meaning TEXT NOT NULL,
  phonetic TEXT,
  example_sentence TEXT,
  example_translation TEXT,
  cefr_level TEXT,
  part_of_speech TEXT,
  audio_path TEXT,
  source_document_id TEXT REFERENCES vault_documents(id) ON DELETE SET NULL,
  source_excerpt TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  tags_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vocab_lang_type
  ON vocabulary_items(language_id, item_type, deleted_at);

CREATE TABLE IF NOT EXISTS flashcards (
  id TEXT PRIMARY KEY,
  vocabulary_id TEXT NOT NULL REFERENCES vocabulary_items(id) ON DELETE CASCADE,
  language_id TEXT NOT NULL REFERENCES languages(id) ON DELETE CASCADE,
  card_type TEXT NOT NULL DEFAULT 'recognition',
  state INTEGER NOT NULL DEFAULT 0,
  due_at INTEGER NOT NULL,
  stability REAL NOT NULL DEFAULT 0,
  difficulty REAL NOT NULL DEFAULT 0,
  elapsed_days INTEGER NOT NULL DEFAULT 0,
  scheduled_days INTEGER NOT NULL DEFAULT 0,
  learning_steps INTEGER NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  last_review_at INTEGER,
  suspended INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_flashcards_due
  ON flashcards(language_id, suspended, due_at);

CREATE TABLE IF NOT EXISTS review_logs (
  id TEXT PRIMARY KEY,
  flashcard_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  state INTEGER NOT NULL,
  due_at INTEGER NOT NULL,
  stability REAL NOT NULL,
  difficulty REAL NOT NULL,
  elapsed_days INTEGER NOT NULL,
  last_elapsed_days INTEGER NOT NULL,
  scheduled_days INTEGER NOT NULL,
  reviewed_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_review_logs_card_reviewed
  ON review_logs(flashcard_id, reviewed_at);

CREATE TABLE IF NOT EXISTS study_schedules (
  id TEXT PRIMARY KEY,
  language_id TEXT REFERENCES languages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  rule_json TEXT NOT NULL,
  start_time_hhmm TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  reminder_enabled INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS study_events (
  id TEXT PRIMARY KEY,
  language_id TEXT REFERENCES languages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_study_events_starts
  ON study_events(language_id, starts_at);

CREATE TABLE IF NOT EXISTS study_tasks (
  id TEXT PRIMARY KEY,
  language_id TEXT REFERENCES languages(id) ON DELETE CASCADE,
  linked_document_id TEXT REFERENCES vault_documents(id) ON DELETE SET NULL,
  schedule_id TEXT REFERENCES study_schedules(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  estimated_minutes INTEGER,
  due_at INTEGER,
  remind_at INTEGER,
  snoozed_until INTEGER,
  is_completed INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_due
  ON study_tasks(is_completed, due_at);

CREATE TABLE IF NOT EXISTS study_sessions (
  id TEXT PRIMARY KEY,
  language_id TEXT REFERENCES languages(id) ON DELETE CASCADE,
  task_id TEXT REFERENCES study_tasks(id) ON DELETE SET NULL,
  schedule_id TEXT REFERENCES study_schedules(id) ON DELETE SET NULL,
  activity_type TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  duration_minutes INTEGER NOT NULL,
  notes TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_study_sessions_lang_started
  ON study_sessions(language_id, started_at);

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  language_id TEXT NOT NULL REFERENCES languages(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resources_lang_category
  ON resources(language_id, category);

CREATE TABLE IF NOT EXISTS sticky_notes (
  id TEXT PRIMARY KEY,
  language_id TEXT REFERENCES languages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  color_token TEXT NOT NULL DEFAULT 'sage',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sticky_notes_lang_order
  ON sticky_notes(language_id, sort_order);
