import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ACTIVE_CHECKOUT_STATES} from '../src/card-plans.js';
import {runAdminQuery, validD1Target} from './admin-d1.mjs';

const usage = 'Usage: npm run upgrade:comp -- <card-id> --remote | --local [--persist-to=PATH]';

export function grantStatements(cardId) {
  if (typeof cardId !== 'string' || !/^[a-f0-9]{24}$/.test(cardId)) throw new Error('Expected a 24-character card ID.');
  // Wrangler accepts SQL text. Only the validated hexadecimal identifier is interpolated.
  const activeCheckout = `EXISTS (SELECT 1 FROM card_upgrade_attempts a
    WHERE a.card_id = p.card_id AND a.state IN (${ACTIVE_CHECKOUT_STATES}))`;
  return {
    grant: `INSERT INTO card_complimentary_upgrades(card_id)
      SELECT p.card_id FROM card_entitlements p
      WHERE p.card_id = '${cardId}' AND p.free_limit = 10 AND p.plus_limit = 100
        AND p.has_plus = 0 AND NOT ${activeCheckout}
      ON CONFLICT(card_id) DO NOTHING
      RETURNING 1 AS granted`,
    status: `SELECT CASE
        WHEN c.id IS NULL THEN 'missing'
        WHEN p.free_limit IS NOT 10 OR p.plus_limit IS NOT 100 THEN 'ineligible'
        WHEN p.paid_attempt_id IS NOT NULL THEN 'paid'
        WHEN p.has_plus THEN 'complimentary'
        WHEN ${activeCheckout} THEN 'pending'
        ELSE 'retry'
      END AS status
      FROM (SELECT '${cardId}' AS id) target
      LEFT JOIN cards c ON c.id = target.id
      LEFT JOIN card_entitlements p ON p.card_id = c.id`
  };
}

function main() {
  const [cardId, mode, ...extra] = process.argv.slice(2);
  if (!validD1Target(mode, extra) || !/^[a-f0-9]{24}$/.test(cardId ?? '')) {
    console.error(usage);
    return 1;
  }
  const {grant, status} = grantStatements(cardId);
  try {
    if (runAdminQuery(grant, mode, extra).results?.[0]?.granted === 1) {
      console.log('Granted complimentary Plus for this card. Its message limit is now 100.');
      return 0;
    }
    const outcome = runAdminQuery(status, mode, extra).results?.[0]?.status;
    if (outcome === 'complimentary') {
      console.log('This card already has complimentary Plus.');
      return 0;
    }
    const messages = {
      missing: 'Card not found.',
      ineligible: 'Only cards on the 10-to-100 message plan are eligible.',
      paid: 'This card already has a paid upgrade.',
      pending: 'This card has an active Stripe checkout. Wait for it to settle or expire before retrying.'
    };
    console.error(messages[outcome] ?? 'No grant was confirmed. Check the card and retry.');
    return 1;
  } catch {
    console.error('Could not confirm the grant. Check migration 0006 and Wrangler access, then retry safely.');
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
