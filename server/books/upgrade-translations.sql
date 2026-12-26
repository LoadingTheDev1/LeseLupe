-- Sentence translations. The id is a fingerprint of the sentence; who asked is not stored.
CREATE TABLE IF NOT EXISTS translations (id TEXT PRIMARY KEY, tr TEXT NOT NULL, added INTEGER NOT NULL);
-- New sentences a day: one row per device (a fingerprint that changes every day), deleted the next day, and a total with who = ''.
CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who));
