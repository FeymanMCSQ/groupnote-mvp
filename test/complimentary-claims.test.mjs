import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import worker from '../src/worker.js';
import {hashClaimToken} from '../src/complimentary-claims.js';
import {sqliteBinding} from './d1.mjs';

const origin = 'http://127.0.0.1:8787';
const token = 'a'.repeat(64);
const form = {title:'Fixture',recipient:'Recipient',creator:'Organiser',requestId:'b'.repeat(48),acquisitionSource:'school_email'};
const migrations = new URL('../migrations/', import.meta.url);
const shell = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const metrics = readFileSync(new URL('../scripts/stripe-upgrade-metrics.sql', import.meta.url), 'utf8');

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('PRAGMA foreign_keys=ON');
  for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(file,migrations),'utf8'));
  const env = {DB:sqliteBinding(db),RATE_SALT:'fixture',GROUPNOTE_CARD_LIMITS_ENABLED:'true',GROUPNOTE_PURCHASES_ENABLED:'true',
    STRIPE_MODE:'test',STRIPE_RETURN_ORIGIN:origin,STRIPE_SANDBOX_ACCOUNT_ID:'acct_fixture',STRIPE_PLUS_PRICE_ID:'price_fixture',
    STRIPE_API_KEY:['rk','test','fixture'].join('_'),STRIPE_WEBHOOK_SECRET:['whsec','fixture'].join('_'),
    ASSETS:{fetch:async()=>new Response(shell,{headers:{'content-type':'text/html'}})}};
  const count = table => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
  async function send(path, method='GET', body, headers={}) {
    const tasks=[];
    const response=await worker.fetch(new Request(origin+path,{method,headers:{origin,'content-type':'application/json',...headers},
      body:body===undefined?undefined:JSON.stringify(body)}),env,{waitUntil(task){tasks.push(task);}});
    await Promise.all(tasks);
    return response;
  }
  return {db,send,count,
    async issue(seconds=60){
      db.prepare('INSERT INTO complimentary_card_claims(token_hash,expires_at) VALUES(?,unixepoch()+?)').run(await hashClaimToken(token),seconds);
    },
    claim(fields={},headers){return send('/api/cards','POST',{...form,complimentaryClaim:token,...fields},headers);},
    redeemed(){return db.prepare('SELECT redeemed_at FROM complimentary_card_claims').get().redeemed_at;}
  };
}

test('opening a claim link and invalid form submissions leave it unused; creation grants normal Plus privileges',async t=>{
  const app=setup(t);
  await app.issue();
  for (const method of ['GET','HEAD','GET']) assert.equal((await app.send('/#create?claim='+token,method)).status,200);
  assert.equal((await app.claim({title:''})).status,400);
  assert.equal(app.redeemed(),null);
  assert.equal(app.count('cards'),0);
  const created=await app.claim();
  assert.equal(created.status,201);
  const {id,ownerKey}=await created.json();
  assert.ok(app.redeemed()>0);
  assert.equal(app.count('cards'),1);
  assert.equal(app.count('card_complimentary_upgrades'),1);
  assert.equal(app.count('card_upgrade_attempts'),0);
  assert.equal(app.db.prepare('SELECT token_hash FROM complimentary_card_claims').get().token_hash,await hashClaimToken(token));
  assert.deepEqual(app.db.prepare(metrics).all().map(({event,source,count})=>({event,source,count})),[{event:'upgrade_complimentary',source:'school_email',count:1}]);
  assert.equal(app.db.prepare("SELECT count FROM acquisition_counts WHERE event='card_created' AND source='school_email'").get().count,1);
  const getCard=async()=> (await app.send('/api/cards/'+id)).json();
  const read=await getCard();
  assert.equal(read.card_plan,'plus');
  assert.equal(read.message_limit,100);
  assert.equal(read.purchase_available,false);
  assert.ok(!JSON.stringify(read).includes(ownerKey));
  assert.equal((await app.send('/api/cards/'+id+'/checkout','POST',{ownerKey})).status,409);
  const insert=app.db.prepare('INSERT INTO messages(id,card_id,author,body,emoji) VALUES(?,?,?,?,?)');
  for(let i=0;i<98;i++)insert.run('fixture-message-'+i,id,'Guest','Fixture','');
  for(const status of [201,201,409])assert.equal((await app.send('/api/cards/'+id+'/messages','POST',{author:'Guest',body:'Fixture contribution'})).status,status);
  assert.equal((await getCard()).messages.length,100);
});

test('expired, unknown and unauthorised claims cannot create a card or consume the token',async t=>{
  const app=setup(t);
  await app.issue(0);
  assert.equal((await app.claim()).status,410);
  assert.equal((await app.claim({complimentaryClaim:'c'.repeat(64)})).status,410);
  assert.equal((await app.claim({complimentaryClaim:'invalid'})).status,400);
  assert.equal((await app.claim({requestId:undefined})).status,400);
  app.db.exec('UPDATE complimentary_card_claims SET expires_at=unixepoch()+600');
  assert.equal((await app.claim({}, {origin:'https://other.example'})).status,403);
  assert.equal((await app.claim({}, {'content-type':'text/plain'})).status,415);
  assert.equal(app.count('cards'),0);
  assert.equal(app.count('card_complimentary_upgrades'),0);
  assert.equal(app.count('card_creation_requests'),0);
  assert.equal(app.redeemed(),null);
  const regular=await app.send('/api/cards','POST',{...form,card_plan:'plus',message_limit:100});
  assert.equal(regular.status,201);
  const {id}=await regular.json();
  const card=await (await app.send('/api/cards/'+id)).json();
  assert.equal(card.card_plan,'free');
  assert.equal(card.message_limit,10);
  assert.equal(app.count('card_complimentary_upgrades'),0);
});

test('one concurrent claim wins, only its exact retry recovers the organiser key, and deletion does not reset the link',async t=>{
  const app=setup(t);
  await app.issue();
  const attempts=[{requestId:'d'.repeat(48)},{requestId:'e'.repeat(48)}];
  const responses=await Promise.all(attempts.map(attempt=>app.claim(attempt)));
  assert.deepEqual(responses.map(r=>r.status).sort(),[201,410]);
  const index=responses.findIndex(r=>r.status===201);
  const original=await responses[index].json();
  assert.deepEqual(await (await app.claim(attempts[index])).json(),original);
  const repeat=await app.claim(attempts[1-index]);
  assert.equal(repeat.status,410);
  assert.ok(!JSON.stringify(await repeat.json()).includes(original.ownerKey));
  assert.equal(app.count('cards'),1);
  assert.equal(app.count('card_creation_requests'),1);
  assert.equal(app.count('card_complimentary_upgrades'),1);
  assert.equal(app.db.prepare("SELECT count FROM acquisition_counts WHERE event='card_created'").get().count,1);
  assert.equal((await app.send('/api/cards/'+original.id,'DELETE',{ownerKey:original.ownerKey})).status,200);
  assert.equal((await app.claim(attempts[index])).status,410);
  assert.equal((await app.claim({requestId:'f'.repeat(48)})).status,410);
  assert.ok(app.redeemed()>0);
  assert.equal(app.count('cards'),0);
});

test('a failed entitlement insert rolls back card creation and leaves the claim redeemable',async t=>{
  const app=setup(t);
  await app.issue();
  app.db.exec(`CREATE TRIGGER fixture_failure BEFORE INSERT ON card_complimentary_upgrades
    BEGIN SELECT RAISE(ABORT, 'fixture failure'); END`);
  assert.equal((await app.claim()).status,500);
  for(const table of ['cards','card_message_limits','card_complimentary_upgrades','card_creation_requests','card_events'])assert.equal(app.count(table),0);
  assert.equal(app.redeemed(),null);
  app.db.exec('DROP TRIGGER fixture_failure');
  assert.equal((await app.claim()).status,201);
  assert.equal(app.count('card_complimentary_upgrades'),1);
});
