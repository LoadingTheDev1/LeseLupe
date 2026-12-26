CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, lang TEXT NOT NULL, grade TEXT NOT NULL, catalog_id TEXT,
  words INTEGER NOT NULL, permission TEXT NOT NULL, version INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL,
  file TEXT, parts INTEGER, bytes INTEGER, pages INTEGER -- only for books shown as real PDF pages
);
CREATE TABLE IF NOT EXISTS parts (file TEXT NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, added INTEGER NOT NULL, PRIMARY KEY (file, n));
-- Sentence translations. The id is a fingerprint of the sentence; who asked is not stored.
CREATE TABLE IF NOT EXISTS translations (id TEXT PRIMARY KEY, tr TEXT NOT NULL, added INTEGER NOT NULL);
-- New sentences a day: one row per device (a fingerprint that changes every day), deleted the next day, and a total with who = ''.
CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who));
