-- Existing cards have no policy row and retain their 200-message cap.
CREATE TABLE IF NOT EXISTS card_message_limits (
  card_id TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
  free_limit INTEGER NOT NULL CHECK (free_limit BETWEEN 1 AND 199),
  plus_limit INTEGER NOT NULL CHECK (plus_limit > free_limit AND plus_limit <= 200),
  paid_attempt_id TEXT UNIQUE
);

-- Stripe references outlive the card for payment reconciliation. The FK erases
-- the card link on deletion. No card content, capability, or cardholder data.
CREATE TABLE IF NOT EXISTS card_upgrade_attempts (
  id TEXT PRIMARY KEY,
  card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
  stripe_account_id TEXT NOT NULL,
  stripe_price_id TEXT NOT NULL,
  stripe_session_id TEXT UNIQUE,
  return_origin TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'starting'
    CHECK (state IN ('starting', 'open', 'processing', 'expired', 'failed', 'paid')),
  analytics_allowed INTEGER NOT NULL CHECK (analytics_allowed IN (0, 1)),
  initiated_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT,
  failed_at TEXT,
  review_reason TEXT CHECK (review_reason IN ('card_deleted', 'already_upgraded', 'session_not_recorded'))
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_card_upgrade ON card_upgrade_attempts(card_id)
WHERE state IN ('starting', 'open', 'processing');
