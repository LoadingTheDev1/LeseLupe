-- Once, for a database made before books could be shown as PDF pages:
ALTER TABLE books ADD COLUMN file TEXT;
ALTER TABLE books ADD COLUMN parts INTEGER;
ALTER TABLE books ADD COLUMN bytes INTEGER;
ALTER TABLE books ADD COLUMN pages INTEGER;
CREATE TABLE IF NOT EXISTS parts (file TEXT NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, added INTEGER NOT NULL, PRIMARY KEY (file, n));
