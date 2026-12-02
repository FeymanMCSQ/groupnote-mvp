export const PLUS_PRICE = {amount: 699, currency: 'aud'};
export const LEGACY_MESSAGE_LIMIT = 200;
export const STANDARD_CARD_LIMITS = {free: 10, plus: 100};
export const ACTIVE_CHECKOUT_STATES = "'starting', 'open', 'processing'";

function localSandbox(url) {
  return ['http:', 'https:'].includes(url.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

function liveOrigin(env) {
  if (env.STRIPE_MODE !== 'live' || env.STRIPE_RETURN_ORIGIN !== env.PUBLIC_SITE_ORIGIN) return null;
  try {
    const url = new URL(env.STRIPE_RETURN_ORIGIN);
    return url.protocol === 'https:' && !localSandbox(url) && url.origin === env.STRIPE_RETURN_ORIGIN ? url.origin : null;
  } catch { return null; }
}

function sandboxMode(env) {
  return (env.STRIPE_MODE ?? 'test') === 'test';
}

export function newCardLimits(env, url) {
  // A production Worker shares its cards across hostnames. Enrolment follows
  // that database so the legacy hostname cannot bypass a new card's limit.
  if (env.GROUPNOTE_CARD_LIMITS_ENABLED !== 'true' ||
      !(liveOrigin(env) || (sandboxMode(env) && localSandbox(url)))) return null;
  const free = Number(env.GROUPNOTE_FREE_MESSAGE_LIMIT ?? STANDARD_CARD_LIMITS.free);
  const plus = Number(env.GROUPNOTE_PLUS_MESSAGE_LIMIT ?? STANDARD_CARD_LIMITS.plus);
  if (!Number.isInteger(free) || !Number.isInteger(plus) || free < 1 || plus <= free || plus > LEGACY_MESSAGE_LIMIT) {
    throw new Error('Invalid message limit configuration');
  }
  return {free, plus};
}

export function stripeConfig(env, url) {
  const live = env.STRIPE_MODE === 'live';
  const account = live ? env.STRIPE_LIVE_ACCOUNT_ID : env.STRIPE_SANDBOX_ACCOUNT_ID;
  const validOrigin = live ? url.origin === liveOrigin(env) : sandboxMode(env) && localSandbox(url);
  const validKey = live ? /^rk_live_\w+$/ : /^rk_test_\w+$/;
  if (!validOrigin || env.STRIPE_RETURN_ORIGIN !== url.origin ||
      !validKey.test(env.STRIPE_API_KEY ?? '') || !/^whsec_\w+$/.test(env.STRIPE_WEBHOOK_SECRET ?? '') ||
      !/^acct_\w+$/.test(account ?? '')) return null;
  return {
    key: env.STRIPE_API_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    account, live,
    price: env.STRIPE_PLUS_PRICE_ID,
    origin: url.origin
  };
}

export function checkoutOrigin(env, url) {
  const primary = liveOrigin(env);
  const legacy = primary && url.origin === env.MARKETING_REDIRECT_FROM;
  const target = legacy ? new URL(primary) : url;
  return purchasesEnabled(env, stripeConfig(env, target)) ? target.origin : null;
}

export function purchasesEnabled(env, stripe) {
  return env.GROUPNOTE_PURCHASES_ENABLED === 'true' && /^price_\w+$/.test(stripe?.price ?? '');
}

export function missingLimitsTable(error) {
  return /no such table:\s*(?:main\.)?card_message_limits\b/i.test(String(error));
}

export async function withCardEntitlements(query) {
  try {
    return await query('card_entitlements');
  } catch (error) {
    if (!/no such table:\s*(?:main\.)?card_entitlements\b/i.test(String(error))) throw error;
    // The previous schema still enforces and reports every existing Stripe entitlement.
    return query(`(SELECT card_id, free_limit, plus_limit, paid_attempt_id,
      paid_attempt_id IS NOT NULL AS has_plus FROM card_message_limits)`);
  }
}
