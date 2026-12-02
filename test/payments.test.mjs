import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {sqliteBinding} from './d1.mjs';
import worker from '../src/worker.js';
import {grantStatements} from '../scripts/grant-complimentary-upgrade.mjs';

const origin = 'http://localhost:8787';
const publicOrigin = 'https://groupnote.app';
const legacyOrigin = 'https://groupnote.example.workers.dev';
const accountId = 'acct_fixture_sandbox';
const liveAccountId = 'acct_fixture_live';
const priceId = 'price_fixture_plus';
// These are local fixtures. Fetch is intercepted for every Stripe request.
const testKey = ['rk', 'test', 'localfixture'].join('_');
const liveKey = ['rk', 'live', 'localfixture'].join('_');
const testSigningSecret = ['whsec', 'localfixture'].join('_');
const shell = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const metrics = readFileSync(new URL('../scripts/stripe-upgrade-metrics.sql', import.meta.url), 'utf8');
const migrations = ['0001_init.sql', '0002_acquisition_counts.sql', '0003_card_lifecycle.sql', '0004_card_upgrades.sql', '0005_acquisition_sources.sql', '0006_complimentary_upgrades.sql']
  .map(file => readFileSync(new URL('../migrations/' + file, import.meta.url), 'utf8'));

function setup(t, {migrated = true, enabled = true, live = false, grants = true} = {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('PRAGMA foreign_keys=ON');
  for (const migration of migrations.slice(0, migrated ? (grants ? migrations.length : -1) : 3)) db.exec(migration);
  const requestOrigin = live ? publicOrigin : origin;
  const env = {
    DB: sqliteBinding(db), RATE_SALT: 'local-fixture',
    GROUPNOTE_CARD_LIMITS_ENABLED: String(enabled), GROUPNOTE_PURCHASES_ENABLED: String(enabled),
    STRIPE_MODE: live ? 'live' : 'test',
    STRIPE_API_KEY: live ? liveKey : testKey, STRIPE_WEBHOOK_SECRET: testSigningSecret,
    STRIPE_SANDBOX_ACCOUNT_ID: accountId, STRIPE_PLUS_PRICE_ID: priceId, STRIPE_RETURN_ORIGIN: requestOrigin,
    ...(live ? {PUBLIC_SITE_ORIGIN: publicOrigin, MARKETING_REDIRECT_FROM: legacyOrigin, STRIPE_LIVE_ACCOUNT_ID: liveAccountId} : {}),
    ASSETS: {fetch: async () => new Response(shell, {headers: {'content-type': 'text/html'}})}
  };
  let requestNumber = 0;
  async function send(path, method = 'GET', body, {headers, site = requestOrigin} = {}) {
    return worker.fetch(new Request(site + path, {
      method, headers: {
        'content-type': 'application/json', origin: site,
        'cf-connecting-ip': 'fixture-' + (++requestNumber), ...headers
      },
      body: typeof body === 'string' || body === undefined ? body : JSON.stringify(body)
    }), env);
  }
  async function create(options = {}, request) {
    const result = await send('/api/cards', 'POST', {
      title: 'Fixture card', recipient: 'Fixture recipient', creator: 'Fixture organiser',
      excludeFromAnalytics: true, ...options
    }, request);
    assert.equal(result.status, 201);
    return result.json();
  }
  const card = id => '/api/cards/' + id;
  const checkout = (c, options = {}) => send(card(c.id) + '/checkout', 'POST', {ownerKey: c.ownerKey, ...options});
  const add = (id, options = {}) => send(card(id) + '/messages', 'POST', {
    author: 'Fixture guest', body: 'Fixture message', excludeFromAnalytics: true, ...options
  });
  function seed(id, count) {
    const insert = db.prepare('INSERT INTO messages(id, card_id, author, body, emoji) VALUES (?, ?, ?, ?, ?)');
    for (let i = 0; i < count; i++) insert.run('fixture-' + id + '-' + i, id, 'Fixture', 'Message fixture', '');
  }
  async function webhook(session, {
    type = 'checkout.session.completed', signature, event = {}, site, timestamp = Math.floor(Date.now() / 1000)
  } = {}) {
    const raw = JSON.stringify({object: 'event', id: 'evt_fixture', livemode: live,
      type, data: {object: session}, ...event});
    const signed = createHmac('sha256', testSigningSecret).update(timestamp + '.' + raw).digest('hex');
    return send('/api/stripe/webhook', 'POST', raw, {
      headers: {'stripe-signature': signature ?? ('t=' + timestamp + ',v1=' + signed)}, site
    });
  }
  return {db, env, send, create, card, checkout, webhook, add, seed};
}

function mockStripe(t, {live = false} = {}) {
  const calls = [];
  const sessions = new Map();
  const createdByKey = new Map();
  const price = {id: priceId, object: 'price', livemode: live, active: true, type: 'one_time', unit_amount: 699, currency: 'aud'};
  let actualAccount = live ? liveAccountId : accountId;
  const registerSession = session => {
    sessions.set(session.id, session);
    return session;
  };
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    assert.equal(url.origin, 'https://api.stripe.com');
    assert.equal(request.headers.get('authorization'), 'Bearer ' + (live ? liveKey : testKey));
    assert.equal(request.headers.get('stripe-version'), '2026-11-18.endive');
    const method = request.method;
    const form = method === 'POST' ? Object.fromEntries(new URLSearchParams(await request.text())) : null;
    const key = request.headers.get('idempotency-key');
    calls.push({path: url.pathname, method, form, key, expand: url.searchParams.get('expand[0]')});
    if (url.pathname === '/v1/account') return Response.json({id: actualAccount, object: 'account'});
    if (url.pathname === '/v1/prices/' + priceId) return Response.json(price);
    if (method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      let id = createdByKey.get(key);
      if (!id) {
        id = (live ? 'cs_live_fixture' : 'cs_test_fixture') + (sessions.size + 1);
        createdByKey.set(key, id);
        registerSession({
          id, object: 'checkout.session', livemode: live, mode: 'payment', status: 'open', payment_status: 'unpaid',
          amount_total: price.unit_amount, currency: price.currency, expires_at: Number(form.expires_at),
          client_reference_id: form.client_reference_id, metadata: {groupnote_attempt: form['metadata[groupnote_attempt]']},
          url: 'https://checkout.stripe.com/c/pay/' + id,
          line_items: {has_more: false, data: [{quantity: 1, price: {...price}}]}
        });
      }
      return Response.json(sessions.get(id));
    }
    const session = sessions.get(url.pathname.split('/').at(-1));
    assert.ok(session, 'Unexpected Stripe request: ' + url.pathname);
    return Response.json(session);
  });
  return {calls, sessions, createdByKey, price,
    account(id) { actualAccount = id; },
    state(session, status, payment_status) { return registerSession({...session, status, payment_status}); },
    first() { return [...sessions.values()][0]; }
  };
}

function grantComplimentary(db, cardId) {
  const {grant, status} = grantStatements(cardId);
  const {changes} = db.prepare(grant).run();
  return {changes, status: db.prepare(status).get().status};
}

test('complimentary grants persist, enforce the 100-message cap, and report separately from Stripe payments', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  const card = await app.create({acquisitionSource:'school_email',excludeFromAnalytics:false});
  const read = async () => (await app.send(app.card(card.id))).json();
  assert.equal((await read()).message_limit, 10);
  assert.deepEqual(grantComplimentary(app.db,card.id), {changes:1,status:'complimentary'});
  assert.deepEqual(grantComplimentary(app.db,card.id), {changes:0,status:'complimentary'});
  const upgraded = await read();
  assert.equal(upgraded.card_plan, 'plus');
  assert.equal(upgraded.message_limit, 100);
  assert.equal(upgraded.purchase_available, false);
  assert.ok(!('granted_at' in upgraded));
  assert.equal((await app.checkout(card)).status, 409);
  assert.equal(stripe.calls.length, 0);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM card_upgrade_attempts').get().n, 0);
  assert.equal(app.db.prepare('SELECT paid_attempt_id FROM card_message_limits WHERE card_id=?').get(card.id).paid_attempt_id, null);
  assert.deepEqual(app.db.prepare(metrics).all().map(({event,source,count})=>[event,source,count]), [['upgrade_complimentary','school_email',1]]);
  app.seed(card.id, 98);
  assert.equal((await app.add(card.id)).status, 201);
  assert.equal((await app.add(card.id)).status, 201);
  assert.equal((await app.add(card.id)).status, 409);
  assert.equal((await read()).messages.length, 100);
  assert.equal((await app.send(app.card(card.id), 'DELETE', {ownerKey:card.ownerKey})).status, 200);
  assert.equal(app.db.prepare('SELECT card_id FROM card_complimentary_upgrades').get().card_id, null);
  assert.equal(app.db.prepare(metrics).get().source, 'unattributed');
});

test('public callers cannot grant complimentary Plus, even with an organiser key', async t => {
  const app = setup(t);
  const card = await app.create({complimentary:true, message_limit:100, paid_attempt_id:'fabricated'});
  assert.equal((await app.send(app.card(card.id)+'/complimentary-upgrade', 'POST', {ownerKey:card.ownerKey})).status, 404);
  assert.equal((await app.checkout(card, {complimentary:true})).status, 400);
  assert.equal((await app.send(app.card(card.id)+'/events', 'POST', {
    event:'upgrade_complimentary', eventId:'a'.repeat(48)
  })).status, 400);
  const stored = await (await app.send(app.card(card.id))).json();
  assert.equal(stored.message_limit, 10);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM card_complimentary_upgrades').get().n, 0);
  assert.throws(()=>grantStatements("' OR 1=1 --"), /24-character card ID/);
});

test('grants refuse missing, legacy, paid, and in-flight cards and keep a late Stripe payment in the ledger', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  assert.deepEqual(grantComplimentary(app.db,'f'.repeat(24)), {changes:0,status:'missing'});
  app.env.GROUPNOTE_CARD_LIMITS_ENABLED = 'false';
  const legacy = await app.create();
  assert.deepEqual(grantComplimentary(app.db,legacy.id), {changes:0,status:'ineligible'});
  app.env.GROUPNOTE_CARD_LIMITS_ENABLED = 'true';
  const paidCard = await app.create();
  assert.equal((await app.checkout(paidCard)).status, 200);
  assert.deepEqual(grantComplimentary(app.db,paidCard.id), {changes:0,status:'pending'});
  assert.equal((await app.webhook(stripe.state(stripe.first(),'complete','paid'))).status, 200);
  assert.deepEqual(grantComplimentary(app.db,paidCard.id), {changes:0,status:'paid'});

  const compCard = await app.create();
  assert.equal((await app.checkout(compCard)).status, 200);
  const open = [...stripe.sessions.values()].at(-1);
  assert.equal((await app.webhook(stripe.state(open,'expired','unpaid'), {type:'checkout.session.expired'})).status, 200);
  assert.deepEqual(grantComplimentary(app.db,compCard.id), {changes:1,status:'complimentary'});
  assert.equal((await app.webhook(stripe.state(open,'complete','paid'))).status, 200);
  const attempt = app.db.prepare('SELECT state, review_reason FROM card_upgrade_attempts WHERE card_id=?').get(compCard.id);
  assert.deepEqual({...attempt}, {state:'paid',review_reason:'already_upgraded'});
  assert.equal(app.db.prepare('SELECT paid_attempt_id FROM card_message_limits WHERE card_id=?').get(compCard.id).paid_attempt_id, null);
  const upgraded = await (await app.send(app.card(compCard.id))).json();
  assert.equal(upgraded.message_limit, 100);
});

test('migration 0006 preserves existing paid entitlements and attempts', async t => {
  const app = setup(t, {grants:false});
  const stripe = mockStripe(t);
  const card = await app.create();
  assert.equal((await app.checkout(card)).status, 200);
  assert.equal((await app.webhook(stripe.state(stripe.first(),'complete','paid'))).status, 200);
  const snapshot = () => ['card_message_limits','card_upgrade_attempts'].map(table=>app.db.prepare(`SELECT * FROM ${table}`).all());
  const previous = snapshot();
  assert.equal((await (await app.send(app.card(card.id))).json()).message_limit, 100);
  app.db.exec(migrations.at(-1));
  app.db.exec(migrations.at(-1));
  assert.deepEqual(snapshot(), previous);
  assert.equal((await (await app.send(app.card(card.id))).json()).message_limit, 100);
});

test('one additive migration preserves existing records and the grandfathered 200-message limit', async t => {
  const app = setup(t, {migrated: false, enabled: false});
  const legacy = await app.create({excludeFromAnalytics: false});
  app.seed(legacy.id, 198);
  const before = app.db.prepare('SELECT id,admin_hash,created_at FROM cards').all();
  app.db.exec(migrations[3]);
  app.db.exec(migrations[3]);
  assert.deepEqual(app.db.prepare('SELECT id,admin_hash,created_at FROM cards').all(), before);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM card_events').get().n, 1);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM card_message_limits').get().n, 0);
  app.env.GROUPNOTE_CARD_LIMITS_ENABLED = 'true';
  app.env.GROUPNOTE_PURCHASES_ENABLED = 'true';
  assert.equal((await app.checkout(legacy)).status, 403);
  assert.equal((await app.add(legacy.id)).status, 201); // 199
  assert.equal((await app.add(legacy.id)).status, 201); // 200
  assert.equal((await app.add(legacy.id)).status, 409); // 201 rejected
  const card = await (await app.send(app.card(legacy.id))).json();
  assert.equal(card.messages.length, 200);
  assert.ok(!('card_plan' in card));
});

test('free cards pass at 9 and 10, reject 11, and keep retry and concurrency semantics', async t => {
  const app = setup(t);
  const requestId = 'a'.repeat(48);
  const card = await app.create({requestId});
  assert.deepEqual(await app.create({requestId}), card);
  const read = async () => (await app.send(app.card(card.id))).json();
  assert.equal((await read()).message_limit, 10);
  app.seed(card.id, 8);
  assert.equal((await app.add(card.id)).status, 201);
  const ids = ['b', 'c', 'd'].map(c => c.repeat(48));
  const results = await Promise.all(ids.map(requestId => app.add(card.id, {requestId})));
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409, 409]);
  assert.equal((await app.add(card.id, {requestId: ids[results.findIndex(r => r.status === 201)]})).status, 201);
  assert.equal((await read()).messages.length, 10);
  app.env.GROUPNOTE_PURCHASES_ENABLED = 'false';
  assert.equal((await app.checkout(card)).status, 503);
  assert.equal((await read()).purchase_available, false);
  assert.equal((await app.add(card.id)).status, 409);
});

test('limits are configured server-side and old or external origins cannot enable the sandbox', async t => {
  const app = setup(t);
  app.env.GROUPNOTE_FREE_MESSAGE_LIMIT = '12';
  app.env.GROUPNOTE_PLUS_MESSAGE_LIMIT = '90';
  const card = await app.create();
  assert.equal((await (await app.send(app.card(card.id))).json()).message_limit, 12);
  app.env.GROUPNOTE_FREE_MESSAGE_LIMIT = '15';
  assert.equal((await (await app.send(app.card(card.id))).json()).message_limit, 12);
  const publicPage = await app.send('/', 'GET', undefined, {site:'https://groupnote.app'});
  assert.equal(publicPage.headers.get('x-robots-tag'), 'index, follow');
  assert.doesNotMatch(await publicPage.text(), /groupnote-card-plans/);
  const checkoutReturn = await app.send('/?checkout=complete');
  assert.equal(checkoutReturn.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(checkoutReturn.headers.get('referrer-policy'), 'no-referrer');
  assert.match(await checkoutReturn.text(), /groupnote-card-plans/);
  const response = await app.send(app.card(card.id) + '/checkout', 'POST', {ownerKey: card.ownerKey}, {site:'https://groupnote.app'});
  assert.equal(response.status, 503);
  app.env.STRIPE_API_KEY = ['rk','live','fixture'].join('_');
  assert.equal((await app.checkout(card)).status, 503);
});

test('live Checkout stays off before rollout and can start only on the canonical HTTPS origin', async t => {
  const app = setup(t, {live: true, enabled: false});
  const stripe = mockStripe(t, {live: true});
  const existing = await app.create();
  const publicPage = await app.send('/');
  assert.equal(publicPage.headers.get('x-robots-tag'), 'index, follow');
  assert.doesNotMatch(await publicPage.text(), /groupnote-card-plans/);
  assert.equal((await app.checkout(existing)).status, 503);
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM card_message_limits').get().n, 0);
  assert.equal(stripe.calls.length, 0);

  app.env.GROUPNOTE_CARD_LIMITS_ENABLED = 'true';
  app.env.GROUPNOTE_PURCHASES_ENABLED = 'true';
  assert.equal((await app.checkout(existing)).status, 403);
  const card = await app.create({}, {site:legacyOrigin});
  const legacyCard = await (await app.send(app.card(card.id), 'GET', undefined, {site:legacyOrigin})).json();
  assert.equal(legacyCard.message_limit, 10);
  assert.equal(legacyCard.purchase_available, true);
  assert.equal(legacyCard.checkout_origin, publicOrigin);
  const legacyPrivatePage = await app.send('/?card='+card.id, 'GET', undefined, {site:legacyOrigin});
  assert.equal(legacyPrivatePage.status, 200);
  assert.equal(legacyPrivatePage.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await app.send('/?checkout=complete')).headers.get('referrer-policy'), 'no-referrer');
  assert.ok(!('checkout_origin' in await (await app.send(app.card(card.id))).json()));
  for (const site of [legacyOrigin, origin, 'http://groupnote.app', 'https://wrong.example']) {
    assert.equal((await app.send(app.card(card.id)+'/checkout', 'POST', {ownerKey:card.ownerKey}, {site})).status,503);
  }
  app.env.STRIPE_API_KEY = testKey;
  assert.equal((await app.checkout(card)).status, 503);
  app.env.STRIPE_API_KEY = liveKey;
  app.env.STRIPE_RETURN_ORIGIN = 'https://wrong.example';
  assert.equal((await app.checkout(card)).status, 503);
  app.env.STRIPE_RETURN_ORIGIN = publicOrigin;
  assert.equal(stripe.calls.length, 0);
  stripe.account(accountId);
  assert.equal((await app.checkout(card)).status, 500);
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM card_upgrade_attempts').get().n, 0);
  stripe.account(liveAccountId);
  stripe.price.livemode = false;
  assert.equal((await app.checkout(card)).status, 503);
  assert.equal(stripe.sessions.size, 0);
  stripe.price.livemode = true;
  assert.equal((await app.checkout(card)).status, 200);
  const request = stripe.calls.find(c=>c.method==='POST');
  assert.equal(request.form.success_url, publicOrigin+'/?checkout=complete');
  assert.equal(request.form.cancel_url, publicOrigin+'/?checkout=cancel');
  assert.equal(stripe.first().livemode, true);
});

test('live fulfilment rejects sandbox data and settles the verified live session after sales stop', async t => {
  const app = setup(t, {live: true});
  const stripe = mockStripe(t, {live: true});
  const card = await app.create();
  assert.equal((await app.checkout(card)).status, 200);
  const paid = stripe.state(stripe.first(), 'complete', 'paid');
  assert.equal((await app.webhook(paid, {site:legacyOrigin})).status, 503);
  assert.equal((await app.webhook(paid, {event:{livemode:false}})).status, 400);
  assert.equal((await app.webhook(paid, {event:{account:accountId}})).status, 400);
  assert.equal((await app.webhook({...paid,id:'cs_test_fixture'})).status, 400);
  paid.line_items.data[0].price.livemode = false;
  assert.equal((await app.webhook(paid)).status, 400);
  paid.line_items.data[0].price.livemode = true;
  assert.equal((await (await app.send(app.card(card.id))).json()).message_limit, 10);
  app.env.GROUPNOTE_PURCHASES_ENABLED = 'false';
  assert.equal((await app.webhook(paid, {event:{account:liveAccountId}})).status, 200);
  assert.equal((await app.webhook(paid)).status, 200);
  const upgraded = await (await app.send(app.card(card.id))).json();
  assert.equal(upgraded.message_limit, 100);
  assert.equal(upgraded.purchase_available, false);
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM card_upgrade_attempts WHERE paid_at IS NOT NULL').get().n, 1);
});

test('checkout authorises the organiser, rejects injected pricing and reuses one Stripe session', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  const card = await app.create();
  assert.equal((await app.checkout({...card, ownerKey:'wrong-key'})).status, 403);
  assert.equal((await app.checkout(card, {price: 'price_untrusted'})).status, 400);
  assert.equal((await app.send(app.card(card.id)+'/checkout', 'POST', {ownerKey: card.ownerKey}, {
    headers: {origin:'https://untrusted.example'}
  })).status, 403);
  assert.equal(stripe.calls.length, 0);
  stripe.account('acct_other');
  assert.equal((await app.checkout(card)).status, 500);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM card_upgrade_attempts').get().n, 0);
  stripe.account(accountId);
  const responses = await Promise.all([app.checkout(card, {excludeFromAnalytics: true}), app.checkout(card, {excludeFromAnalytics: true})]);
  assert.deepEqual(responses.map(r => r.status), [200, 200]);
  const first = await responses[0].json();
  assert.deepEqual(await responses[1].json(), first);
  assert.deepEqual(await (await app.checkout(card)).json(), first);
  const attempts = app.db.prepare('SELECT * FROM card_upgrade_attempts').all();
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].analytics_allowed, 0);
  assert.equal(app.db.prepare(metrics).all().length, 0);
  assert.equal(stripe.createdByKey.size, 1);
  const creates = stripe.calls.filter(c => c.method === 'POST');
  const {form, key} = creates[0];
  assert.ok(creates.every(call => call.key === key && JSON.stringify(call.form) === JSON.stringify(form)));
  assert.equal(form.mode, 'payment');
  assert.equal(form.ui_mode, 'hosted_page');
  assert.equal(form['line_items[0][price]'], priceId);
  assert.equal(form['line_items[0][quantity]'], '1');
  assert.equal(form['adaptive_pricing[enabled]'], 'false');
  assert.equal(form.success_url, origin + '/?checkout=complete');
  assert.equal(form.cancel_url, origin + '/?checkout=cancel');
  assert.equal(form['metadata[groupnote_attempt]'], attempts[0].id);
  assert.doesNotMatch(JSON.stringify(form), new RegExp(card.id + '|' + card.ownerKey + '|Fixture'));
  assert.equal((await (await app.send(app.card(card.id))).json()).card_plan, 'free');
});

test('a paid webhook upgrades once and the card accepts 99 and 100 messages but rejects 101', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  const card = await app.create({acquisitionSource:'google_ads',excludeFromAnalytics:false});
  assert.equal((await app.checkout(card)).status, 200);
  const paid = stripe.state(stripe.first(), 'complete', 'paid');
  const results = await Promise.all([
    app.webhook(paid), app.webhook(paid, {type:'checkout.session.async_payment_succeeded'})
  ]);
  assert.deepEqual(results.map(r => r.status), [200, 200]);
  assert.equal((await app.webhook({...paid, payment_status:'unpaid'}, {type:'checkout.session.async_payment_failed'})).status, 200);
  assert.equal((await app.checkout(card)).status, 409);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM card_upgrade_attempts WHERE paid_at IS NOT NULL').get().n, 1);
  assert.deepEqual(app.db.prepare(metrics).all().map(({event,source,count})=>[event,source,count]), [
    ['upgrade_initiated','google_ads',1], ['upgrade_paid','google_ads',1]
  ]);
  app.env.GROUPNOTE_PURCHASES_ENABLED = 'false';
  app.seed(card.id, 98);
  assert.equal((await app.add(card.id)).status, 201); // 99
  assert.equal((await app.add(card.id)).status, 201); // 100
  assert.equal((await app.add(card.id)).status, 409); // 101 rejected
  const available = await (await app.send(app.card(card.id))).json();
  assert.equal(available.message_limit, 100);
  assert.equal(available.card_plan, 'plus');
  assert.equal(available.messages.length, 100);
  assert.ok(!JSON.stringify(available).includes(paid.id));
});

test('forged, mismatched, expired-signature and unpaid webhook data cannot grant Plus', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  const card = await app.create();
  await app.checkout(card);
  const open = stripe.first();
  const paid = stripe.state(open, 'complete', 'paid');
  assert.equal((await app.webhook(paid, {signature:'t=1,v1=00'})).status, 400);
  assert.equal((await app.webhook(paid, {timestamp: Math.floor(Date.now()/1000)-301})).status, 400);
  assert.equal((await app.webhook(paid, {event:{livemode:true}})).status, 400);
  assert.equal((await app.webhook(paid, {event:{account:'acct_other'}})).status, 400);
  for (const changes of [{amount_total:1}, {currency:'usd'}, {id:'cs_test_other'}, {mode:'subscription'}, {livemode:true}]) {
    assert.equal((await app.webhook({...paid, ...changes})).status, 400);
  }
  paid.line_items.data[0].price.id = 'price_wrong';
  assert.equal((await app.webhook(paid)).status, 400);
  assert.equal(stripe.calls.at(-1).expand, 'line_items');
  paid.line_items.data[0].price.id = priceId;
  const unpaid = stripe.state(paid, 'complete', 'unpaid');
  assert.equal((await app.webhook(unpaid)).status, 200);
  assert.equal((await app.webhook(unpaid, {type:'checkout.session.async_payment_succeeded'})).status, 503);
  assert.equal(app.db.prepare('SELECT state FROM card_upgrade_attempts').get().state,'processing');
  assert.equal((await app.checkout(card)).status, 409);
  assert.equal((await (await app.send(app.card(card.id))).json()).message_limit, 10);
});

test('a failed or expired session frees the slot without resurrecting on reordered unpaid events', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  const card = await app.create();
  const original = await (await app.checkout(card)).json();
  // Closing Stripe Checkout leaves the unpaid open session reusable.
  assert.deepEqual(await (await app.checkout(card)).json(), original);
  const unpaid = stripe.state(stripe.first(), 'complete', 'unpaid');
  assert.equal((await app.webhook(unpaid, {type:'checkout.session.async_payment_failed'})).status, 200);
  assert.equal((await app.webhook(unpaid)).status, 200);
  assert.equal(app.db.prepare('SELECT state FROM card_upgrade_attempts').get().state, 'failed');
  assert.equal((await app.checkout(card)).status, 200);
  const second = [...stripe.sessions.values()][1];
  const expired = stripe.state(second, 'expired', 'unpaid');
  assert.equal((await app.webhook(expired, {type:'checkout.session.expired'})).status, 200);
  assert.equal((await app.checkout(card)).status, 200);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM card_upgrade_attempts WHERE failed_at IS NOT NULL').get().n, 2);
  assert.equal((await (await app.send(app.card(card.id))).json()).card_plan, 'free');
});

test('a paid webhook retries after D1 rolls back and retains a deleted-card reconciliation record', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  const card = await app.create();
  await app.checkout(card);
  const paid = stripe.state(stripe.first(), 'complete', 'paid');
  app.db.exec(`CREATE TRIGGER temporary_failure BEFORE UPDATE OF paid_attempt_id ON card_message_limits
    BEGIN SELECT RAISE(ABORT, 'Fixture DB failure'); END;`);
  assert.equal((await app.webhook(paid)).status, 500);
  assert.equal(app.db.prepare('SELECT state FROM card_upgrade_attempts').get().state, 'open');
  app.db.exec('DROP TRIGGER temporary_failure');
  assert.equal((await app.webhook(paid)).status, 200);
  assert.equal((await (await app.send(app.card(card.id))).json()).card_plan, 'plus');

  const deletedCard = await app.create();
  await app.checkout(deletedCard);
  const pending = [...stripe.sessions.values()][1];
  assert.equal((await app.send(app.card(deletedCard.id), 'DELETE', {ownerKey: deletedCard.ownerKey})).status, 200);
  app.env.GROUPNOTE_PURCHASES_ENABLED = 'false';
  const latePayment = stripe.state(pending, 'complete', 'paid');
  assert.equal((await app.webhook(latePayment)).status, 200);
  const audit = app.db.prepare('SELECT card_id, state, review_reason FROM card_upgrade_attempts WHERE stripe_session_id=?').get(pending.id);
  assert.deepEqual({...audit}, {card_id:null, state:'paid', review_reason:'card_deleted'});
  assert.equal((await app.send(app.card(deletedCard.id))).status, 404);
});

test('a lost checkout binding retries the original Stripe session instead of creating another', async t => {
  const app = setup(t);
  const stripe = mockStripe(t);
  const card = await app.create();
  app.db.exec(`CREATE TRIGGER temporary_failure BEFORE UPDATE OF stripe_session_id ON card_upgrade_attempts
    BEGIN SELECT RAISE(ABORT, 'Fixture DB failure'); END;`);
  assert.equal((await app.checkout(card)).status, 500);
  assert.equal(stripe.createdByKey.size, 1);
  assert.equal(app.db.prepare('SELECT stripe_session_id FROM card_upgrade_attempts').get().stripe_session_id, null);
  app.db.exec('DROP TRIGGER temporary_failure');
  assert.equal((await app.checkout(card)).status, 200);
  assert.equal(stripe.createdByKey.size, 1);
});
