-- Keep only the digest of the bearer token. A used link stays used even
-- if its card is deleted.
CREATE TABLE IF NOT EXISTS complimentary_card_claims (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  redeemed_at INTEGER
);
