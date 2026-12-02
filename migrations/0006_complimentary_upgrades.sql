-- Keep the administrative grant separate from the Stripe payment ledger.
-- Deletion removes the card link while retaining the aggregate grant record.
CREATE TABLE IF NOT EXISTS card_complimentary_upgrades (
  id INTEGER PRIMARY KEY,
  card_id TEXT UNIQUE REFERENCES card_message_limits(card_id) ON DELETE SET NULL,
  granted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE VIEW IF NOT EXISTS card_entitlements AS
SELECT p.card_id, p.free_limit, p.plus_limit, p.paid_attempt_id,
  (p.paid_attempt_id IS NOT NULL OR g.card_id IS NOT NULL) AS has_plus
FROM card_message_limits p
LEFT JOIN card_complimentary_upgrades g ON g.card_id = p.card_id;
