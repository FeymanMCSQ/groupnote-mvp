import Stripe from 'stripe';
import {randomToken} from './analytics.js';
import {ACTIVE_CHECKOUT_STATES, PLUS_PRICE, purchasesEnabled, withCardEntitlements} from './card-plans.js';

const apiVersion = '2026-11-18.endive';
const integrationIdentifier = 'groupnote-plus-wqjfnxrk';
const webhookTypes = new Set([
  'checkout.session.completed', 'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed', 'checkout.session.expired'
]);
const signatureLimit = 256 * 1024;
const epochSeconds = () => Math.floor(Date.now() / 1000);
const problem = (error, status) => ({error, status});

function sdk(config) {
  return new Stripe(config.key, {
    apiVersion, httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 1, timeout: 8000
  });
}

async function verifyAccount(stripe, config) {
  const account = await stripe.accounts.retrieve(null);
  if (account.id !== config.account) throw new Error('Stripe account mismatch');
}

function matchesSession(session, attempt, config) {
  const id = config.live ? /^cs_live_\w+$/ : /^cs_test_\w+$/;
  return session?.object === 'checkout.session' && session.livemode === config.live &&
    session.mode === 'payment' && id.test(session.id ?? '') &&
    (!attempt.stripe_session_id || session.id === attempt.stripe_session_id) &&
    session.metadata?.groupnote_attempt === attempt.id &&
    session.client_reference_id === attempt.id &&
    session.amount_total === PLUS_PRICE.amount && session.currency === PLUS_PRICE.currency;
}

function matchesLineItem(session, attempt, config) {
  const items = session.line_items;
  const item = items?.data?.[0];
  return items?.has_more === false && items.data.length === 1 && item.quantity === 1 &&
    item.price?.id === attempt.stripe_price_id && item.price?.livemode === config.live && item.price?.type === 'one_time' &&
    item.price?.unit_amount === PLUS_PRICE.amount && item.price?.currency === PLUS_PRICE.currency;
}

function hostedUrl(session) {
  try {
    const url = new URL(session.url);
    return url.origin === 'https://checkout.stripe.com' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export async function startCheckout(env, config, id, adminHash, excludeAnalytics) {
  if (!purchasesEnabled(env, config)) return problem('Upgrades are currently unavailable.', 503);
  const db = env.DB;
  const card = await withCardEntitlements(table => db.prepare(`SELECT p.has_plus FROM cards c
    JOIN ${table} p ON p.card_id=c.id WHERE c.id=? AND c.admin_hash=?`).bind(id, adminHash).first());
  if (!card) return problem('An eligible organiser link is required.', 403);
  if (card.has_plus) return problem('This card already has Plus.', 409);

  const stripe = sdk(config);
  await verifyAccount(stripe, config);
  await withCardEntitlements(table => db.prepare(`INSERT INTO card_upgrade_attempts
    (id,card_id,stripe_account_id,stripe_price_id,return_origin,expires_at,analytics_allowed)
    SELECT ?,c.id,?,?,?,?,? FROM cards c JOIN ${table} p ON p.card_id=c.id
    WHERE c.id=? AND c.admin_hash=? AND p.has_plus=0 ON CONFLICT DO NOTHING`)
    .bind(randomToken(), config.account, config.price, config.origin, epochSeconds() + 7200, excludeAnalytics ? 0 : 1, id, adminHash).run());
  const attempt = await withCardEntitlements(table => db.prepare(`SELECT a.* FROM card_upgrade_attempts a
    JOIN ${table} p ON p.card_id=a.card_id
    WHERE a.card_id=? AND a.state IN (${ACTIVE_CHECKOUT_STATES}) AND p.has_plus=0`).bind(id).first());
  if (!attempt) return problem('This card is no longer eligible for an upgrade.', 409);
  if (attempt.stripe_account_id !== config.account || attempt.return_origin !== config.origin) {
    return problem('The existing checkout needs support review.', 409);
  }
  if (attempt.state === 'processing') return problem('Stripe is still confirming this payment.', 409);

  let session;
  if (attempt.stripe_session_id) {
    session = await stripe.checkout.sessions.retrieve(attempt.stripe_session_id);
  } else {
    // The same immutable request and Stripe idempotency key are reused after a
    // network error. Stop well before Stripe can forget that key after 24h.
    if (attempt.expires_at - epochSeconds() <= 1860) {
      await db.prepare(`UPDATE card_upgrade_attempts SET review_reason='session_not_recorded'
        WHERE id=? AND state='starting' AND stripe_session_id IS NULL`).bind(attempt.id).run();
      return problem('The existing checkout needs support review.', 409);
    }
    const price = await stripe.prices.retrieve(attempt.stripe_price_id);
    if (price.id !== attempt.stripe_price_id || price.livemode !== config.live || !price.active ||
        price.type !== 'one_time' || price.unit_amount !== PLUS_PRICE.amount || price.currency !== PLUS_PRICE.currency) {
      return problem('The configured upgrade price is unavailable.', 503);
    }
    session = await stripe.checkout.sessions.create({
      mode: 'payment', ui_mode: 'hosted_page', adaptive_pricing: {enabled: false},
      line_items: [{price: attempt.stripe_price_id, quantity: 1}],
      integration_identifier: integrationIdentifier,
      metadata: {groupnote_attempt: attempt.id}, client_reference_id: attempt.id,
      expires_at: attempt.expires_at,
      success_url: attempt.return_origin + '/?checkout=complete',
      cancel_url: attempt.return_origin + '/?checkout=cancel'
    }, {idempotencyKey: 'groupnote-upgrade-' + attempt.id});
  }
  if (!matchesSession(session, attempt, config)) return problem('The existing checkout needs support review.', 409);
  if (session.status !== 'open' || session.payment_status !== 'unpaid' || session.expires_at <= epochSeconds()) {
    return problem('Stripe is updating this checkout. Check again shortly.', 409);
  }
  const url = hostedUrl(session);
  if (!url) return problem('Checkout is currently unavailable.', 503);
  const saved = await db.prepare(`UPDATE card_upgrade_attempts SET stripe_session_id=?,state='open',review_reason=NULL
    WHERE id=? AND state IN ('starting','open') AND (stripe_session_id IS NULL OR stripe_session_id=?)`)
    .bind(session.id, attempt.id, session.id).run();
  if (!saved.meta?.changes || !await withCardEntitlements(table => db.prepare(`SELECT 1 FROM card_upgrade_attempts a
    JOIN ${table} p ON p.card_id=a.card_id
    WHERE a.id=? AND a.card_id=? AND a.state='open' AND p.has_plus=0`).bind(attempt.id, id).first())) {
    return problem('This checkout is no longer available.', 409);
  }
  return {url};
}

async function readRawWebhook(request) {
  if (!request.body || Number(request.headers.get('content-length') || 0) > signatureLimit) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > signatureLimit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

async function settlePaid(db, attempt, sessionId) {
  // Both updates commit together. A deleted or previously upgraded card stays
  // in the reconciliation ledger without recreating or changing that card.
  await withCardEntitlements(table => db.batch([
    db.prepare(`UPDATE card_upgrade_attempts SET stripe_session_id=?,state='paid',
      paid_at=COALESCE(paid_at,datetime('now')),
      review_reason=CASE WHEN card_id IS NULL THEN 'card_deleted'
        WHEN EXISTS(SELECT 1 FROM ${table} p WHERE p.card_id=card_upgrade_attempts.card_id
          AND p.has_plus=1 AND (p.paid_attempt_id IS NULL OR p.paid_attempt_id<>card_upgrade_attempts.id)) THEN 'already_upgraded'
        ELSE NULL END
      WHERE id=? AND state<>'paid' AND (stripe_session_id IS NULL OR stripe_session_id=?)`)
      .bind(sessionId, attempt.id, sessionId),
    db.prepare(`UPDATE card_message_limits SET paid_attempt_id=?
      WHERE paid_attempt_id IS NULL AND card_id=(SELECT card_id FROM card_upgrade_attempts
        WHERE id=? AND stripe_session_id=? AND state='paid' AND review_reason IS NULL)`)
      .bind(attempt.id, attempt.id, sessionId)
  ]));
}

export async function handleStripeWebhook(request, env, config) {
  if (!config) return problem('Stripe webhook is unavailable.', 503);
  const signature = request.headers.get('stripe-signature');
  if (!signature) return problem('Invalid Stripe signature.', 400);
  const raw = await readRawWebhook(request);
  if (!raw) return problem('Invalid webhook payload size.', 413);
  const stripe = sdk(config);
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, signature, config.webhookSecret,
      300, Stripe.createSubtleCryptoProvider());
  } catch { return problem('Invalid Stripe signature or payload.', 400); }
  if (event.livemode !== config.live || (event.account != null && event.account !== config.account) || event.context != null) {
    return problem('Unexpected Stripe environment.', 400);
  }
  if (!webhookTypes.has(event.type)) return {};
  const snapshot = event.data?.object;
  const id = snapshot?.metadata?.groupnote_attempt;
  if (typeof id !== 'string' || !/^[a-f0-9]{48}$/.test(id)) return {}; // Checkout unrelated to GroupNote.
  const db = env.DB;
  const attempt = await db.prepare('SELECT * FROM card_upgrade_attempts WHERE id=?').bind(id).first();
  if (!attempt || attempt.stripe_account_id !== config.account || attempt.return_origin !== config.origin || !matchesSession(snapshot, attempt, config)) {
    return problem('Unexpected Stripe checkout.', 400);
  }
  if (attempt.state === 'paid') return {}; // The durable result already exists.

  await verifyAccount(stripe, config);
  const session = await stripe.checkout.sessions.retrieve(snapshot.id, {expand: ['line_items']});
  if (session.id !== snapshot.id || !matchesSession(session, attempt, config) || !matchesLineItem(session, attempt, config)) {
    return problem('Stripe checkout details did not match.', 400);
  }
  if (session.status === 'complete' && session.payment_status === 'paid') {
    await settlePaid(db, attempt, session.id);
    return {};
  }
  if (session.payment_status !== 'unpaid') return problem('Unexpected Stripe payment status.', 400);
  if (event.type === 'checkout.session.async_payment_succeeded') return problem('Stripe has not confirmed payment yet.', 503);
  const state = event.type === 'checkout.session.expired' && session.status === 'expired' ? 'expired'
    : event.type === 'checkout.session.async_payment_failed' && session.status === 'complete' ? 'failed'
    : event.type === 'checkout.session.completed' && session.status === 'complete' ? 'processing' : null;
  if (!state) return problem('Stripe has not confirmed the checkout state.', 503);
  await db.prepare(`UPDATE card_upgrade_attempts SET stripe_session_id=?,state=?,
    failed_at=CASE WHEN ? IN ('expired','failed') THEN COALESCE(failed_at,datetime('now')) ELSE failed_at END,
    review_reason=CASE WHEN card_id IS NULL THEN 'card_deleted' ELSE NULL END
    WHERE id=? AND state IN (${ACTIVE_CHECKOUT_STATES}) AND (stripe_session_id IS NULL OR stripe_session_id=?)`)
    .bind(session.id, state, state, attempt.id, session.id).run();
  return {};
}
