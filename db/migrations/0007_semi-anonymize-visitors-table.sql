-- Migration number: 0007 	 2026-11-30T12:32:05.326-05:00

-- Cleanup indexes from old hit counter/visitors table
DROP INDEX IF EXISTS idx_hit_counter_url_timestamp;
DROP INDEX IF EXISTS idx_hit_counter_url_visitor_timestamp;
DROP INDEX IF EXISTS idx_url;
DROP INDEX IF EXISTS idx_visitor_id;
DROP INDEX IF EXISTS idx_timestamp;

-- Recreate visitors table
DROP TABLE IF EXISTS visitors;

CREATE TABLE visitors (
	id TEXT PRIMARY KEY NOT NULL,
	timestamp DATETIME NOT NULL
);

ALTER TABLE hit_counter
ADD COLUMN last_visits JSON NOT NULL DEFAULT '[]';

ALTER TABLE hit_counter
ADD COLUMN average_visit_time INTEGER;
