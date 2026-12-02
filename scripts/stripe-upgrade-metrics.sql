-- UTC, aggregate only. Expirations and asynchronous failures count as failed.
WITH attributed_attempts AS (
  SELECT p.initiated_at, p.paid_at, p.failed_at, COALESCE(a.source, 'unattributed') AS source
  FROM card_upgrade_attempts p LEFT JOIN card_analytics a ON a.card_id = p.card_id
  WHERE p.analytics_allowed = 1
), events(event, occurred_at, source) AS (
  SELECT 'upgrade_initiated', initiated_at, source FROM attributed_attempts
  UNION ALL
  SELECT 'upgrade_paid', paid_at, source FROM attributed_attempts WHERE paid_at IS NOT NULL
  UNION ALL
  SELECT 'upgrade_failed', failed_at, source FROM attributed_attempts WHERE failed_at IS NOT NULL
  UNION ALL
  SELECT 'upgrade_complimentary', g.granted_at, COALESCE(a.source, 'unattributed')
  FROM card_complimentary_upgrades g LEFT JOIN card_analytics a ON a.card_id = g.card_id
)
SELECT date(occurred_at) AS day_utc, event, source, count(*) AS count
FROM events
GROUP BY day_utc, event, source
ORDER BY day_utc, event, source;
