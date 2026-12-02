-- SQLite cannot extend a CHECK constraint in place. Copy existing records
-- verbatim so campaign, share, invitation and retry history remain intact.
CREATE TABLE card_analytics_next (
  card_id TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
  analytics_id TEXT NOT NULL UNIQUE,
  source TEXT CHECK (source IS NULL OR source IN ('school_email', 'uni_email', 'google_ads', 'direct', 'other'))
);
INSERT INTO card_analytics_next (card_id, analytics_id, source)
SELECT card_id, analytics_id, source FROM card_analytics;
DROP TABLE card_analytics;
ALTER TABLE card_analytics_next RENAME TO card_analytics;

CREATE TABLE card_events_next (
  event_id TEXT PRIMARY KEY,
  analytics_id TEXT NOT NULL,
  event TEXT NOT NULL CHECK (event IN ('card_created', 'share_clicked', 'invite_opened', 'contribution_added', 'card_deleted')),
  occurred_at TEXT NOT NULL DEFAULT (datetime('now')),
  source TEXT CHECK (source IS NULL OR source IN ('school_email', 'uni_email', 'google_ads', 'direct', 'other')),
  method TEXT CHECK (method IS NULL OR method IN ('copy_link', 'native_share')),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('attempted', 'copied', 'completed', 'cancelled', 'failed', 'manual_copy', 'fallback_copied')),
  acquisition_counted INTEGER NOT NULL DEFAULT 0 CHECK (acquisition_counted IN (0, 1))
);
INSERT INTO card_events_next (event_id, analytics_id, event, occurred_at, source, method, outcome, acquisition_counted)
SELECT event_id, analytics_id, event, occurred_at, source, method, outcome, acquisition_counted FROM card_events;
DROP TABLE card_events;
ALTER TABLE card_events_next RENAME TO card_events;
CREATE INDEX idx_card_events_card_time ON card_events(analytics_id, occurred_at);
CREATE INDEX idx_card_events_time ON card_events(occurred_at);
