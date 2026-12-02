import {randomBytes} from 'node:crypto';
import {hashClaimToken} from '../src/complimentary-claims.js';
import {runAdminQuery, validD1Target} from './admin-d1.mjs';

const [mode, ...options] = process.argv.slice(2);
const expiration = options.filter(option => option.startsWith('--days='));
const extra = options.filter(option => !option.startsWith('--days='));
const daysText = expiration.length ? expiration[0].slice('--days='.length) : '90';
const days = Number(daysText);
if (!validD1Target(mode, extra) || expiration.length > 1 || !/^[1-9][0-9]*$/.test(daysText) || !Number.isSafeInteger(days * 86400)) {
  console.error('Usage: npm run upgrade:link -- --remote|--local [--days=90] [--persist-to=PATH for --local]');
  process.exitCode = 1;
} else {
  try {
    const token = randomBytes(32).toString('hex');
    const tokenHash = await hashClaimToken(token);
    const saved = runAdminQuery(`INSERT INTO complimentary_card_claims(token_hash, expires_at)
      VALUES ('${tokenHash}', unixepoch() + ${days * 86400}) RETURNING 1 AS saved`, mode, extra);
    if (saved.results?.[0]?.saved !== 1) throw new Error('D1 did not save the link.');
    const origin = mode === '--remote' ? 'https://groupnote.app' : 'http://127.0.0.1:8787';
    console.log(`${origin}/#create?claim=${token}`);
  } catch {
    console.error('Could not create the complimentary link. Check migration 0007 and Wrangler access.');
    process.exitCode = 1;
  }
}
