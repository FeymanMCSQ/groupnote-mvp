# GroupNote — minimal group-card web app

A real shareable group-card MVP. The organiser creates a card, contributors add notes without accounts, and the recipient reads the completed card at a link. No subscriptions, email integrations, or AI API calls.

## What works

- Create a card with 9 occasions, 12 occasion-specific templates and 3 classic neutral looks
- Separate organiser link (private key) and contributor invitation link
- Add notes and emoji from separate devices, stored in Cloudflare D1
- Automatically refresh new notes every 15 seconds while viewing a card
- Close/reopen contributions using the organiser link
- Permanently delete a card and its messages using the organiser link
- Print/export the card with the browser's **Save as PDF**
- Basic daily anti-abuse quotas of 5 new cards and 30 notes per network address, plus the card's plan limit
- Mobile-responsive layout; accessibility labels on primary form controls

**Not included:** Payments, premium designs, email sending, rich-text/photo uploads, individual message moderation, user accounts, or a dashboard for browsing existing cards.

## Test locally without paid services

Prerequisite: Node.js 22 or newer. The demo command enables experimental built-in `node:sqlite` (required by Node.js 22.12) and may print an experimental warning. No dependency installation is needed for the demo.

```bash
npm run demo
```

Open `http://localhost:8787`. Data is stored in `.local-demo.sqlite` and persists across restarts. The local demo is not publicly shareable across the internet.

## GroupNote Plus payments

**Status:** GroupNote Plus is live for new cards on `https://groupnote.app/`. The launch check opened Stripe-hosted Checkout at A$6.99 and left the test session unpaid. Hosted payment and fulfilment checks were completed in the Stripe sandbox.

When enrolled, new cards include 10 free messages. An organiser can pay A$6.99 once for a total of 100 messages on that card. Existing cards keep their 200-message allowance. The server records limits at creation and applies them in the same SQL statement that accepts the contribution. Contributors never see a payment prompt. The organiser starts hosted Checkout and returns in the same tab without sending the organiser key or card data to Stripe. A return page never grants Plus.

### Local sandbox setup

1. In [Stripe Sandboxes](https://dashboard.stripe.com/sandboxes), personally select or create the dedicated GroupNote sandbox. Verify its name, account ID and test mode before authorising the Stripe plugin or Stripe CLI profile. Do not give agents access to your signed-in financial dashboard. Keep this authorisation separate from the live account.
2. In the sandbox **Product catalogue**, check for an existing active **GroupNote Plus** product and a **one-time** active **AUD 6.99** price on it. Reuse the exact match. Create only the missing product or price. Record the `price_…` ID and the sandbox `acct_…` ID. Investigate duplicates before selecting a price.
3. In sandbox **Developers / Workbench → API keys**, create a restricted test key. The same sandbox Agent key can authenticate Codex and the local test tools. Enable only the capabilities below. Start the Stripe CLI listener in the same sandbox using a verified dedicated profile or the restricted sandbox key supplied through the listener process's `STRIPE_API_KEY` environment variable. Save the **listener** signing secret and the restricted key in gitignored `test/.dev.vars`. The file should contain only the sandbox secrets `STRIPE_API_KEY` and `STRIPE_WEBHOOK_SECRET`. Keep both values out of chat, terminal transcripts and source control.
4. Apply the migration chain to a disposable local database and start Wrangler using the separate sandbox config. Replace the last two placeholder IDs with the sandbox identifiers. Use the same exact origin for the browser and listener.

```sh
npx wrangler d1 migrations apply DB --config test/wrangler.stripe.toml --local --persist-to .wrangler/stripe-sandbox
npx wrangler dev --config test/wrangler.stripe.toml --local --persist-to .wrangler/stripe-sandbox --ip 127.0.0.1 --port 8787 --var GROUPNOTE_PURCHASES_ENABLED:true --var STRIPE_SANDBOX_ACCOUNT_ID:acct_your_sandbox --var STRIPE_PLUS_PRICE_ID:price_your_sandbox_price
stripe listen --project-name groupnote-sandbox --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to http://localhost:8787/api/stripe/webhook
```

Use the CLI profile command only after you've verified that `groupnote-sandbox` is authenticated in the dedicated sandbox. If your machine needs an IPv4 loopback URL for the listener or browser, override `STRIPE_RETURN_ORIGIN` to `http://127.0.0.1:8787` and use that origin for **both**. `STRIPE_MODE=test` requires a loopback origin and a restricted test key.

| Setting | Purpose |
| --- | --- |
| `GROUPNOTE_CARD_LIMITS_ENABLED` | Enrol new cards in the Free/Plus limits. Enabled in the production configuration. |
| `GROUPNOTE_FREE_MESSAGE_LIMIT`, `GROUPNOTE_PLUS_MESSAGE_LIMIT` | Optional integers, default 10 and 100. Plus must be greater than Free and at most 200. Existing cards keep their recorded policy. |
| `GROUPNOTE_PURCHASES_ENABLED` | Allow new Checkout Sessions while enabled. Enabled in the production configuration. |
| `STRIPE_MODE` | `test` for the isolated loopback sandbox, `live` for the production HTTPS site. |
| `STRIPE_PLUS_PRICE_ID` | Active one-time AUD price configured separately for each environment. |
| `STRIPE_SANDBOX_ACCOUNT_ID`, `STRIPE_LIVE_ACCOUNT_ID` | Expected Stripe account ID for the respective mode. |
| `STRIPE_RETURN_ORIGIN` | Exact Checkout return and webhook origin. In live mode it must match `PUBLIC_SITE_ORIGIN`. |
| `STRIPE_API_KEY`, `STRIPE_WEBHOOK_SECRET` | Private restricted runtime key and matching webhook signing secret. Keep separate per environment. |

**Restricted key requirements.** The Worker uses the first four operations through the official Stripe SDK. The shared sandbox key also uses the two setup capabilities below.

| API operation | Required capability |
| --- | --- |
| `GET /v1/account` | Accounts Read (`connected_account_read`). Confirms the authenticated account ID. |
| `GET /v1/prices/{id}` | Prices Read. The server checks active, one-time, AUD 699 and the configured Stripe mode. |
| `POST /v1/checkout/sessions` | Checkout Sessions Write. Uses one configured price and one quantity, with Stripe idempotency. |
| `GET /v1/checkout/sessions/{id}` with and without `expand[]=line_items` | Checkout Sessions Read, including the expanded price for fulfilment. |
| Create the test catalogue with the same key | Products Write and Prices Write. Write includes Read. |
| Run `stripe listen` with the same key | Debugging Tools Write (`stripecli_session_write`) to start local forwarding. |

The runtime key needs no product or price write, refund, dispute, payout, webhook management or customer management access. Verify any permission errors in the **sandbox** using request logs and grant only what's needed for the operations above. See [restricted keys](https://docs.stripe.com/keys/restricted-api-keys), [Checkout fulfilment](https://docs.stripe.com/checkout/fulfillment), and [webhook verification](https://docs.stripe.com/webhooks).

5. On the local site, create a Free card, open the organiser link and pay using an [official Stripe test payment method](https://docs.stripe.com/testing). Confirm the signed webhook returns 200 and the same card shows Plus with a 100-message limit. Use a second fresh card for a declined test payment and a third for cancellation. Confirm neither gets Plus unless Stripe confirms a successful payment. Simulate redelivery and asynchronous success/failure where available in the chosen sandbox. Record the scenario, sandbox mode, timestamp, verified webhook result and observed cap. Omit secrets, organiser links, card bodies and cardholder data. Node tests exercise mocked decline/expiry events, and cannot substitute for the hosted test.

### Hosted sandbox verification

On 27 November 2026 at 7:54 pm AEDT, Stripe-hosted Checkout completed a simulated A$6.99 payment in the GroupNote sandbox. The local listener forwarded the signed webhook, the Worker returned HTTP 200, and D1 recorded one Plus entitlement with a 100-message limit. A test card decline showed Stripe's decline message and left the limit at 10. Cancelling a separate session restored organiser access and also kept the 10-message limit. A forged signature returned HTTP 400. All 73 automated tests passed. Asynchronous payment events, duplicate deliveries and database rollback remain covered by the local fixtures.

### Migration, monitoring and disable plan

`0004_card_upgrades.sql` adds two empty tables and a partial unique index. It does not rewrite existing cards, contributions or analytics. A missing policy row means the card keeps its legacy 200-message cap. A per-card unique index reserves one active attempt; Stripe retries reuse its opaque attempt ID as the idempotency key. Cancelling in the browser leaves the existing open Session available until it expires. If a Session cannot be recovered before its safe retry window ends, leave the attempt reserved and investigate before allowing a new purchase.

Run `npm test` for local fixtures and mocked, signed Stripe events. The feature uses Checkout completion, async success, async failure and expiry webhooks. The Worker acknowledges a verified successful payment only after D1 commits the ledger and entitlement updates. Keep old price and account configuration usable for in-flight attempts. The following query reports aggregate initiated, paid and failed counts by card acquisition source, excluding Stripe attempts made with analytics disabled. After migration `0006`, `upgrade_complimentary` separately counts administrative grants. A card without a recorded source, including a deleted card whose analytics mapping was removed, appears as `unattributed`. Expired sessions count as failed. A card decline that leaves Checkout open does not count as failed. The query returns no card or payment identifiers.

```sh
npx wrangler d1 execute DB --config test/wrangler.stripe.toml --local --persist-to .wrangler/stripe-sandbox --file scripts/stripe-upgrade-metrics.sql
```

For support, inspect attempts marked with `review_reason` plus attempts with a null `card_id` in `starting`, `open` or `processing`. A deleted card stays deleted. Look up the matching Session in Stripe to review pending payments, refunds or disputes. Investigate any second payment and any Session missing its local ID before closing the case. The owner acts on refunds/disputes manually, subject to the approved policy, and records the decision separately in an access-controlled log. V1 never automatically issues refunds, removes contributed messages or revokes Plus. Keep payment references and cardholder information out of public reports.

To stop sales, switch **`GROUPNOTE_PURCHASES_ENABLED` to false** and leave the webhook destination, signing secret and runtime key active while payments settle. Already-issued Stripe links can remain payable until they expire. For an emergency sales stop, have the owner review and expire open Sessions in Stripe. Preserve the schema, recorded allowances and pending ledger so existing card links, contribution and export continue to work. Once all pending payments are reconciled, new enrolment can be paused independently. Do not roll back to an older Worker that ignores enrolled allowances once sales have started.

### Complimentary Plus for one card

Apply `0006_complimentary_upgrades.sql` and release the Worker that reads the new entitlement before issuing live grants. Operators use Wrangler credentials with permission to write to GroupNote's D1 database. Copy the 24-character ID from `?card=` in the card link and pass only that ID.

```sh
npm run upgrade:comp -- CARD_ID --remote
```

Replace `CARD_ID` with the actual ID. Use `--local` instead of `--remote` for local Wrangler D1, and optionally pass `--persist-to=PATH` to use a specific local database. The command requires an explicit environment. Repeating a successful grant is safe. It grants Plus only to an existing 10/100-plan card and refuses to grant while a Stripe checkout is open, starting or confirming payment. If a genuine payment arrives late after a complimentary grant, the payment remains in the Stripe ledger for review as `already_upgraded`. The existing card link opens the same card with the higher limit.

### Single-use complimentary card links

Apply migrations `0006_complimentary_upgrades.sql` and `0007_complimentary_card_claims.sql` and deploy the Worker before sending production links. Run this command with Wrangler D1 write access and send the URL it prints to the intended organiser.

```sh
npm run upgrade:link -- --remote
```

Links expire 90 days after issuance. Add `--days=30` to set a different lifetime in whole days. For local Wrangler testing use `--local`, optionally with `--persist-to=PATH`, and serve that same local database on `http://127.0.0.1:8787`.

Anyone with the claim URL can use it, so send it privately. Opening or previewing the link leaves it available. The first successful card creation redeems it and grants a 100-message complimentary entitlement. The organiser and invite links then work as usual. Exact retries can recover the same successful creation. A redeemed link stays used after card deletion. D1 stores a digest, the expiry and the time of redemption. Reports count the grant as `upgrade_complimentary`. Use the manual `upgrade:comp` command if the organiser has already created their card.

### Production checklist — separate owner approval required

- Approve the release diff and hosted sandbox evidence. The verified live account has active card payments and payouts. Review the intended business account, support contact, statement descriptor, payout destination and two-factor authentication personally. Finalise tax, refund and customer disclosures before allowing payment.
- The live GroupNote Plus price is active and charges AUD 6.99 once. The production config pins `STRIPE_LIVE_ACCOUNT_ID` and `STRIPE_PLUS_PRICE_ID` to the verified live account and price. It sets `STRIPE_MODE=live` and both site and return origins to `https://groupnote.app`.
- Create a separate live restricted runtime key with Accounts Read, Prices Read and Checkout Sessions Write. In Stripe Workbench create an account-level snapshot webhook destination for `https://groupnote.app/api/stripe/webhook` with API version `2026-11-18.endive`. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`. Review delivered events in Workbench.
- Stage `STRIPE_API_KEY` and `STRIPE_WEBHOOK_SECRET` as encrypted Worker secrets in the reviewed version-upload workflow. Confirm the approved price, account, origin and both flags in the version configuration. `wrangler secret put` deploys immediately, so use [Cloudflare's version staging workflow](https://developers.cloudflare.com/workers/configuration/secrets/) for review.
- After deployment approval, inspect pending production migrations and take a recovery point. Apply `0004` to the production D1 database before deploying the reviewed Worker with both flags `false`. Verify existing card links, 200-message allowances, noindex, and public routes. Confirm the live webhook binding and review the configured price.
- After activation approval, enable `GROUPNOTE_CARD_LIMITS_ENABLED` and `GROUPNOTE_PURCHASES_ENABLED` together. Checkout and webhooks use the canonical origin. New cards created through the legacy Worker hostname follow the same limits, and an organiser's upgrade button opens the card on the canonical site before starting Checkout. Verify the public Checkout price without submitting payment and monitor the first genuine purchase for a paid webhook and the 100-message allowance.
- Monitor Stripe delivery failures, duplicate/late payments, old pending attempts and aggregate counts. Reconcile open cases with Stripe before rotating secrets or retiring the handler. Use the disable plan if the rollout needs to stop.

## Read-only production statistics

With the project's dependencies installed (`npm ci`) and Wrangler authenticated (`npx wrangler login`, or `npx wrangler login --device` if the localhost callback fails), run:

```bash
npm run stats
```

This reads the existing production `groupnote-db` configured in `wrangler.toml` using Wrangler. It reports:

- Total currently stored cards.
- Currently stored cards created in the last 24 hours.
- Total currently stored contributions (messages).
- Currently stored cards with at least 3 contributions.
- Daily card creation counts for the last 14 Australia/Sydney dates: today (partial) and the previous 13 dates, including days with zero cards. Daylight saving is handled automatically.
- An acquisition funnel by campaign source (landing sessions, create-form sessions and card-creation events since tracking was enabled), plus daily source counts for the last 14 Sydney dates.
- A **GroupNote activation funnel**: recorded historical creations/deletions, current cards, distinct cards with share/invitation/contribution activity, 3+ recorded contributions, historical contribution totals, share outcomes and 14 zero-filled Sydney dates of lifecycle events.

**The stored-card and contribution metrics exclude deleted data. Existing test cards and messages may appear.** Those metrics describe data still stored, rather than lifetime usage or unique people. Acquisition counters are separate cumulative counts and remain after card deletion. Database timestamps remain UTC; the command converts hourly aggregate card counts into Australia/Sydney calendar dates. The last-24-hours count remains a rolling window of 24 elapsed hours, rather than a calendar-day count.

The command runs only the read-only SELECT queries in `scripts/stats.sql` and `scripts/activation.sql`. A small Node wrapper passes the SQL to Wrangler's `--command` option, groups the hourly aggregates into Sydney dates and fills zero-count days. It does not deploy the app, apply migrations, modify production data, or return message content, personal names, credentials or organiser keys. No third-party analytics service or extra dependencies are used. Before migration `0002_acquisition_counts.sql` is applied, the original card/contribution statistics still work and acquisition counts are reported as unavailable. Before `0003_card_lifecycle.sql` is applied, acquisition statistics still work and the activation section is unavailable.

If a request fails, the command retries once. If both attempts fail, it exits with an error and reports a safe diagnostic for missing Wrangler dependencies, connectivity, authentication or an invalid response, rather than printing raw CLI output. Follow the reported action; an authentication error can be resolved with `npx wrangler login --device`.

## Minimal acquisition analytics

Use `https://groupnote.app/?src=school_email` for school email outreach, `https://groupnote.app/?src=uni_email` for university email outreach, and `https://groupnote.app/?src=google_ads` as a Google Ads destination. This is manual campaign tagging. GroupNote does not infer `google_ads` from auto-tagging parameters.

- Allowed labels are `school_email`, `uni_email`, `google_ads`, `direct` and `other`. A missing source uses the tab's saved label or `direct`. An unknown value becomes `other` before it is saved or sent. The browser and Worker share the allowlist in `public/acquisition-sources.js`. Keep it in sync with the source filters in `scripts/stats.sql` and the latest D1 lifecycle constraints. Use campaign labels only. Apply `0005_acquisition_sources.sql` before releasing the expanded source list. It preserves existing counts and lifecycle records verbatim.
- Landing and create-form events are counted at most once per tab session, Sydney date and source, using flags in browser `sessionStorage`. No session identifier is sent or stored in D1. The campaign label survives navigation/reloads within that tab. When session storage is blocked, in-memory deduplication works until reload.
- Direct shared-card visits and sample views do not count as landing visits. If a guest later navigates to the homepage or create form, that actual view can count. Opening `/#create` directly records a form open without a landing event. Guest contributions do not emit acquisition events.
- Each successful new card schedules one `card_created` counter, attributed to its allowed campaign label. Older clients/API callers without a source use `direct`. This background write is separate from the card insert; failures cannot turn a successfully created card into a failed request.
- The new `acquisition_counts` table contains **only** Sydney date, allowed source, event type and count. It has no IP address, email, fingerprint, session identifier, card ID, content or organiser-key columns. The write-only, same-origin `POST /api/acquisition` endpoint accepts only landing/form events and source labels; it provides no reporting access and does not use the IP-based abuse quotas. Existing card/message abuse prevention is unchanged.
- These are **approximate tab sessions and independent event counts, not unique users or a linked conversion rate**. Multiple tabs/days can count again, copied tab sessions can share flags, a session may create several cards, and blocked requests can undercount. Client-side counts can also include bots or fabricated requests; they are not an audited traffic measure.
- Acquisition counts start when this change is deployed, have no historical backfill or automatic expiry, and remain after cards are deleted. The existing stored-card/contribution statistics continue to exclude deleted data. Tests and operator visits can appear in both reports.

### Exclude your own browser

Open `https://groupnote.app/?analytics=off` once in each browser/profile/device you use for testing. A confirmation appears. This saves only a local `groupnote-analytics-excluded=1` preference, with no identifier or account. It persists across normal tab sessions and browser restarts. Reload any other open GroupNote tabs after changing the preference. Do not share the opt-out link in outreach; use the normal campaign link.

Excluded browsers send no landing/form/share/invitation events. A boolean opt-out on creation, contribution and deletion requests tells the Worker to skip their analytics; that flag is not stored on the card or in D1. Normal card creation, contributions and organiser controls still work. Operational retry receipts still apply to excluded creations. **Stored-card/contribution totals still include your test cards and messages**; this switch excludes analytics only. Previously recorded events cannot be identified as yours and are not removed or reset. Other visitors can still generate events for a card created by an excluded browser. This repository has no IP-based analytics exclusion; IP hashing remains confined to existing abuse quotas.

To resume counting in that browser, open `https://groupnote.app/?analytics=on`. Clearing site storage, changing browser/profile/device or using a new private-browsing session loses the preference, so opt out again. If browser storage is blocked, `?analytics=off` excludes the current page only and the confirmation says so; use that URL again for each new page load.

## Permanent card lifecycle analytics

The existing acquisition table and its historical counts are preserved. Migration `0003_card_lifecycle.sql` adds three tables and two indexes, with no ALTER, reset, deletion or historical backfill:

- `card_analytics` is a live-card bridge to a new cryptographically random analytics alias and an allowed campaign label. Its foreign key cascades away when the card is deleted. Older cards acquire an alias only when a new tracked action occurs; their original campaign is unknown (`NULL`), and no historical creation/contribution is invented.
- `card_events` retains `card_created`, `share_clicked`, `invite_opened`, `contribution_added` and `card_deleted`, UTC timestamps, the random card alias, fixed share-method/outcome labels and a creation-counter sync marker. Event IDs are deduplication keys, not cross-card visitor IDs. The event table has no foreign key to live cards, so content-free history survives deletion. No full URLs, private keys, names, titles, IPs, emails or message bodies are recorded in it.
- `card_creation_requests` stores only a request-token hash and an operational card ID. These retry receipts survive deletion to prevent an uncertain create request from recreating a deleted card. They contain no raw request token, organiser key or card contents and are separate from analytics filtering.

**Authoritative mutations:** the Worker inserts a card/message and its success event in one D1 batch. A deletion event is guarded by the owner-key hash and committed in the same transaction as the deletion. Failed or unauthorised mutations cannot commit success events. D1 batches are [transactional](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch). If analytics preparation or the batch fails, its transaction rolls back and the Worker retries the operational statements without analytics, logging only a generic warning. Preserving real cards/messages takes priority; this exceptional path can leave history gaps. There is no content-bearing analytics outbox or automatic repair/backfill.

**Acquisition reconciliation:** `card_created` still comes from a successful server insert, not a frontend click. Its existing daily acquisition counter is synced in the background using a transactional per-event marker, so normal retries cannot increment it twice. Stats prints all acquisition creations, lifecycle creations, creations linked to acquisition and pending sync counts. Existing acquisitions without lifecycle links remain unchanged; they may predate this feature or indicate a tracking gap. The November 5, 2026 discrepancy cannot retroactively prove deletion, failed persistence or an incorrect old count.

**Retry handling:** the updated browser generates a private 192-bit token per form submission, reuses it for retries of unchanged fields, and clears it on success. It is held only in page memory and is never stored raw or sent in analytics events. Domain-separated hashes derive the same card result/organiser key or message ID on a repeated request; operational receipts prevent restoring deleted cards. API clients can supply the same 48-character lowercase hex `requestId` when retrying. Keep it private like an organiser key. Older callers without a token remain compatible, but indistinguishable repeated POSTs can create separate real records. New tokens or changed fields represent new submissions. A page reload does not submit a form or create a success event.

**Sharing:** existing Copy Invite Link and Share Card buttons emit `share_clicked` with `copy_link` or `native_share`. One event per click starts as `attempted` and can become `copied`, `completed`, `cancelled`, `failed`, `manual_copy` (prompt shown, copying unknown), or `fallback_copied` (native sharing unavailable). Out-of-order/retried outcome packets cannot add events or downgrade a terminal result. Browser-reported success never means confirmed delivery; people may also share links outside these buttons without an event.

**Invitation opens:** only a successfully loaded card without a `key` query parameter emits an event. A card-specific random event token in tab `sessionStorage` survives refreshes; the server scopes/hashes it to that card and deduplicates it. This is an approximate per-card tab session, not a unique person, invitation delivery or proof that a visitor differs from the organiser. Copied tabs may share storage; blocked storage, cleared storage or new sessions can count again. Browser opt-out applies to all new events.

`POST /api/cards/:id/events` is write-only: same-origin JSON, a 512-character payload limit, fixed fields/events/methods/outcomes, a valid existing card and at most 2,000 new browser events per card per UTC day. Existing action outcomes can finish at that cap. The cap uses event counts rather than IP tracking and never throttles real card/message mutations. Clients cannot send authoritative creation, contribution or deletion events. These checks bound basic abuse; invitation links are public capabilities, so forged client events/bots remain possible and client counts are not an audited measure. There is no public reporting endpoint.

The activation report distinguishes lifetime **recorded** events, distinct card aliases and all currently stored records. Older, excluded or lost events mean these populations differ. Historical contribution totals and the 3+ threshold concern recorded contributions, not reconstructed old messages. Daily counts cover the last 14 Sydney calendar dates including zeroes and today (partial). No conversion percentages are shown. Event history and retry receipts have no automatic expiry. Historical activity that was never recorded cannot be recovered, and anonymous analytics cannot identify genuine separate people.

### Review and deployment instructions

Lifecycle tracking requires the additive `migrations/0003_card_lifecycle.sql`; retain `0001` and `0002` unchanged. Migration `0002` was already applied in the earlier acquisition deployment. **Do not apply production migrations or deploy until the owner explicitly approves this update.** Review pending migrations and the privacy notice first, then apply `0003` **before** deploying the Worker/assets:

```bash
npm test
npx wrangler d1 migrations list groupnote-db --remote
npx wrangler d1 migrations apply groupnote-db --remote
npm run deploy
npm run stats
```

For a local check, run `npm run demo` and visit `http://localhost:8787/?src=uni_email`, then open the create form. The demo loads the included idempotent migrations at startup. The tests use in-memory SQLite and mocked browser requests; they do not contact or change production. Tracking initialization errors, blocked session storage, failed requests, missing analytics tables and failed counter writes are tested alongside normal card creation and guest contributions.

Additional local browser verification on 6 November 2026 passed 15 scenarios using an isolated headless Chrome 156 profile through Playwright 1.65.0; all 34 automated tests also passed. Checks covered real clipboard copying, separate organiser/guest sessions, campaign/session counts, creation/message retries after deliberately dropped responses, contribution persistence, close/reopen and closed-card rejection, browser opt-out, blocked storage/tracking, deletion with retained lifecycle history, and 375px mobile layouts. Visual review caught invisible theme radio inputs expanding the mobile create form to 480px; scoping/sizing those hidden inputs fixed it without changing the visible theme. The final browser rerun verifies layout width against the configured viewport, rather than mobile `innerWidth` alone. Chromium exported five test messages on one A4 PDF page, which passed text and visual review. Native OS share-sheet completion/delivery was not verified; clipboard fallback was exercised and cancellation was simulated explicitly. Tooling and evidence stay in ignored `.dist/` folders, with no app dependency changes. All mutations used a separate disposable local database; production was untouched. The built-in Browser connection remains unavailable, so this verification used the owner-approved Playwright fallback.

## Deploy live on Cloudflare Workers + D1

Live application: **https://groupnote.app**

The custom domain was connected to the existing `groupnote` Worker on 18 November 2026. Wrangler manages its custom-domain route and Cloudflare provisions HTTPS. `PUBLIC_SITE_ORIGIN` sets the new canonical origin. After an initial DNS lookup failure recovered without DNS settings changes, both normal HTTPS requests and the operator's phone/laptop browsers loaded the new domain. Cloudflare, Google, Quad9 and OpenDNS returned consistent records. `MARKETING_REDIRECT_FROM` permanently redirects the old `https://groupnote.sssafiullahhh.workers.dev` public marketing pages to the corresponding new URLs, preserving campaign and opt-out parameters. Both hostnames use the same D1 database. Existing card, organiser, API and creator-query URLs stay on their original hostname and keep working. There is no data migration. Browser analytics preferences are origin-specific; visit `https://groupnote.app/?analytics=off` to exclude your own visits on the new domain.

Search Console setup on 18 November: the `https://groupnote.app/` URL-prefix property is verified and the existing OpenSEO project's Search Console binding now reads it. The new property's `https://groupnote.app/sitemap.xml` submission reports **Success**, with **7 discovered pages**. Google's live homepage test reports **URL is available to Google** and **Page can be indexed**. A single homepage indexing request was accepted into Google's priority crawl queue. The saved index record still reported **Discovered - currently not indexed**, with no previous crawl; an accepted request and successful live test do not establish indexing.

The old Workers property's **Settings → Change of address** validation passed ownership verification for both properties but failed **301-redirect from homepage**, with **Couldn't fetch the page** for `https://groupnote.sssafiullahhh.workers.dev/`. No Change of Address request was completed. Independent normal-DNS GET checks returned the expected 301 to `https://groupnote.app/`, which returned 200; this does not prove Google's fetch succeeded or identify its failure cause. Keep both properties and the public redirects. Google recommends retaining redirects for at least a year. [Google's site-move guidance](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes), [Change of Address](https://support.google.com/webmasters/answer/9370220).

Verification update on 18 November: Google's first new-property verification attempt fetched the homepage but rejected the old tag. The operator then supplied the new property's tag; both public tags are retained in the configuration. All 64 automated tests passed, including multi-tag preservation and old-public-URL redirects with private-link protections. No migration or production database mutation is required for this setup.

Deployed on 3 November 2026 (Australia/Sydney) to the account's confirmed Workers Free plan. The Worker is `groupnote`, with the existing `DB` binding pointing to production D1 database `groupnote-db`. The account and database IDs are configured in `wrangler.toml`; these IDs are not credentials. Migration `0001_init.sql` has been applied. `RATE_SALT` is configured as a Cloudflare Worker secret and is not stored in this repository.

For routine updates to this deployment:

```bash
npm ci
npx wrangler login
npx wrangler d1 migrations list groupnote-db --remote
# Review any pending migrations before applying them:
npx wrangler d1 migrations apply groupnote-db --remote
npm run deploy
```

If browser login cannot reach the localhost callback, use `npx wrangler login --device` and complete the device authorization yourself. Routine deployments preserve the existing Worker secret. Do not recreate the production database or rotate `RATE_SALT` just to redeploy.

For a separate, first-time setup in another Cloudflare account:

1. Run `npm ci` to install the locked Wrangler dependency.
2. Authenticate with `npx wrangler login`.
3. Check `npx wrangler d1 list` first. Reuse `groupnote-db` if it exists; otherwise run `npx wrangler d1 create groupnote-db` once.
4. Configure the target account's `account_id` and the database **UUID** in `wrangler.toml`. Keep `binding = "DB"`.
5. Apply the SQL migration to the live database: `npx wrangler d1 migrations apply groupnote-db --remote`.
6. Configure a cryptographically random daily quota hashing secret using `npx wrangler secret put RATE_SALT`. Never put the secret in source code, Git, or a public message. It is already configured for the live deployment above.
7. Deploy the app: `npm run deploy`.
8. Open the resulting `https://groupnote.<your-subdomain>.workers.dev` URL and test with two different browser sessions (or phones): create card, copy **invite link**, sign as a guest, close and reopen.

To test via Wrangler's local emulator, run `npx wrangler d1 migrations apply groupnote-db --local` then `npm run dev`.

**Do not use Netlify Drop alone:** the static files require the Worker and D1 database for live collaboration.

## Before inviting the public

- Review `public/privacy.html` and confirm its operator contact details, service providers and data retention practices are still accurate before public launch.
- Test deleting cards and make sure the organiser understands that their **URL with `&key=` grants admin rights**. Only use the in-app **Copy invite link** button for contributors.
- Protect public endpoints against automated spam with Cloudflare's available bot controls / Turnstile before large-scale promotion, and consider adding per-message deletion/moderation.
- Card links are *unlisted*, not encrypted or access-controlled. Anyone with the invite link can read the card. Don't put secrets or sensitive information in messages.
- There is no payment flow. Treat this as a free beta until you choose and integrate a payments provider.
- The `GroupNote` name is a placeholder; check names/trademarks before establishing a paid brand.

## First distribution experiment

Share the free tool with ten real card organisers: student societies, project groups, team leads, or birthday organisers. Track **cards created, contributors per card, completed cards, and return organisers** before building premium features. Contributors see the GroupNote branding, creating product exposure without relying on SEO.

For a relevant society resource page or tool listing, use this factual description:

> GroupNote is an online group greeting card tool. Create a card and invite people to sign using one shared link. New cards include up to 10 free messages, and a one-time A$6.99 upgrade raises the limit to 100 total. Guests can sign without accounts. Sending the finished card link or saving it as a PDF is free.

The homepage (`/`) and Christmas page (`/christmas-card`) previously advertised a 200-message limit. Their FAQ copy now shows the current offer for new cards. Use the description above to correct any third-party listing that reused the old copy. Cards created before plan enrolment retain their historical capacity.

Use the clean public homepage for a lasting resource link. For university email outreach, use `https://groupnote.app/?src=uni_email` so the existing aggregate statistics can distinguish that campaign. A group that actually finds the tool useful can link to the appropriate public occasion page from its own resources. These are outreach materials for the operator; this update does not submit listings or contact anyone.

The homepage now displays the same fixed farewell example as the existing interactive sample, including three fictional signatures, in the initial HTML. The sample is labelled fictional and has no connection to stored cards. The how-it-works copy explains the organiser link, account-free signing and closing/delivering a card. Existing product FAQs and distinct occasion examples cover access, the message limit and PDF export. This provides a concrete product demonstration without requiring extra articles or additional public routes.

## File map

- `src/marketing.js` — server-rendered occasion pages, public metadata, sitemap and robots
- `public/templates.js` — shared template IDs, occasions, palettes, greetings and preview markup
- `public/templates.css` — card layouts, accessible miniature picker and print styling
- `public/card-art.svg` — reusable, local vector decorations for the twelve designs
- `test/templates.test.mjs` — catalogue, artwork, contrast and template-persistence tests
- `public/_headers` — default noindex protection for static HTML fallbacks
- `test/marketing.test.mjs` — marketing HTML, indexing directives and occasion compatibility tests

- `public/index.html` — app screen structure
- `public/styles.css` — responsive styling
- `public/app.js` — app interactions and data loading
- `src/worker.js` — server API, quotas, organiser actions
- `migrations/0001_init.sql` — database schema
- `migrations/0002_acquisition_counts.sql` — additive daily acquisition counters
- `migrations/0003_card_lifecycle.sql` — permanent lifecycle events, live aliases and operational retry receipts
- `src/analytics.js` — transactional lifecycle writes and bounded browser-event ingestion
- `test/local-server.mjs` — self-contained local preview backend
- `test/d1.mjs` — local transactional SQLite adapter for the demo and automated tests
- `scripts/stats.sql` — read-only aggregate queries used by `npm run stats`
- `scripts/activation.sql` — read-only lifecycle totals, daily events, share outcomes and acquisition reconciliation

## Notes

Local testing covered the card workflows, including organiser deletion. Browser checks confirmed guest-message submission, persistence after reloading, and a one-page PDF preview. Browser automation could not complete every check; the owner subsequently confirmed the application worked during manual local testing.

Production deployment verification on 3 November 2026 (Australia/Sydney) passed for the homepage and all static assets, privacy page, `/api/health`, card creation, anonymous guest contributions, organiser permission enforcement, close/reopen, closed-card rejection, and persistence across independent HTTP reads. A read-only D1 query confirmed the verification card's messages are stored remotely. `RATE_SALT` was verified as a `secret_text` binding without reading its value. The clearly labelled production verification card was retained; no production data was deleted or reset. Cross-device browser testing and PDF export have not been repeated against production.

## Occasion landing pages and SEO

The public marketing routes are `/`, `/farewell-card`, `/birthday-card`, `/thank-you-card`, `/teacher-thank-you-card`, `/diwali-card`, `/christmas-card` and `/new-year-card`. The Worker renders distinct landing copy, examples, FAQs, titles, descriptions, canonical links and Open Graph metadata into the existing app shell before returning HTML. These pages work for crawlers without JavaScript. The homepage footer links all six occasion collections using ordinary anchors. The homepage and general thank-you page link to the [teacher card experiment](docs/seo-experiments.md) in context. Static CSS, JavaScript and images continue through the asset service. Marketing HTML uses `no-store` because indexing directives depend on query parameters.

The occasion CTAs open the existing creator, with an editable suggested title, occasion and theme. Each main occasion offers two designs from the shared template catalogue, with three neutral alternatives. There is one creator and one set of card/contribution/organiser APIs. No dependencies or database migrations are required. Landing pages reuse the existing landing/form analytics, session deduplication, campaign labels and browser opt-out, without adding analytics dimensions. `?src=uni_email` works on each occasion page.

### Local checks and release

```bash
npm test
npm run demo
# Open http://localhost:8787/farewell-card (also birthday-card and christmas-card)
# Optional production bundle validation, without publishing
npx wrangler deploy --dry-run
```

After reviewing and approving publication, deploy the Worker and assets together with the existing script. A static-assets-only upload will not include the server-rendered pages.

```bash
npm run deploy
```

This update needs no production database command. Existing migrations remain unchanged. Verify all six occasion routes, `/sitemap.xml`, `/robots.txt` and a shared card's `X-Robots-Tag` response header after deployment. The local demo uses its own loopback origin in canonical links. Wrangler local development uses the configured public origin, matching production output.

Local verification on 8 November 2026 passed all 45 automated tests, including the original 34 analytics/regression tests. A separate disposable demo database and isolated Chrome contexts passed no-JavaScript landing/FAQ checks, all three preset creations, editable titles, campaign-session deduplication, real clipboard sharing, independent guest contribution persistence, organiser permissions, close/reopen, closed-card rejection and persistent opt-out. Landing pages and forms had no horizontal overflow at 320, 375, 768 and 1365 pixels. Desktop/mobile screenshots were reviewed, with no uncaught JavaScript errors. All browser assertions completed and the report was saved, but the browser test process subsequently exited with Windows access-violation code `0xC0000005` during shutdown. Twelve read-only checks against Wrangler's local emulator verified actual asset routing, canonical output, private/fallback/API noindex headers, sitemap and robots. The production bundle also passed a Wrangler dry run. Browser tooling and screenshots remain in ignored `.dist/` folders. No production deployment or database change was performed.

### Public origin and future domains

`PUBLIC_SITE_ORIGIN` in `wrangler.toml` is the single production origin setting used for all canonical URLs, Open Graph URLs and sitemap locations. It currently points to `https://groupnote.app`. Query parameters are excluded from these metadata URLs.

For a future domain move, attach the domain to this Worker and change `PUBLIC_SITE_ORIGIN` to its HTTPS origin. To enable permanent redirects, add `MARKETING_REDIRECT_FROM` under `[vars]`, set to the old origin. Only public marketing requests on that explicitly configured old origin receive a 301 redirect. Campaign query parameters are preserved. Shared cards, organiser links and creator queries continue on their existing origin. Enable this optional setting only after the new domain is attached and tested; the current setting moves the old Workers marketing URLs to `groupnote.app`.

### Indexing protection

Only the eight public marketing URLs are in the sitemap. Requests with `card`, `key`, `occasion` or `checkout` query parameters receive `noindex, nofollow` in both the HTML and the HTTP response header. On the teacher page, all query variants are noindex, including campaign links that still use the existing acquisition tracking. Card API responses also carry this header. The SPA sets its robots meta tag to noindex while displaying creation, sample or card views. The static shell and `_headers` default to noindex, protecting alternative asset URLs and unknown SPA fallback paths. Marketing responses explicitly enable indexing only on the allowlisted public routes. Card contents and organiser keys are never interpolated into marketing HTML or SEO metadata.

`robots.txt` allows crawling so crawlers can read the noindex directives. Blocking those URLs in robots.txt would prevent Google from seeing noindex. These directives guide cooperative search engines. Existing invitation-link access still applies to people who have a card link. [Google's noindex guidance](https://developers.google.com/search/docs/crawling-indexing/block-indexing)

### Google Search Console setup after deployment

The operator-provided Google HTML verification tokens are configured as a comma-separated `GOOGLE_SITE_VERIFICATION` value in `wrangler.toml`. Each non-empty distinct token is published as a separate escaped meta tag in the document head. Both the old and new property's supplied tags are retained during the domain move for ongoing ownership checks. After publishing, return to the matching URL-prefix property in Search Console and click **Verify**, then submit the sitemap using the steps below. These tags are public ownership identifiers, not credentials.

1. In Google Search Console, add a **URL-prefix** property for `https://groupnote.app/`, including HTTPS and the trailing slash, or verify the `groupnote.app` Domain property using Google's supplied DNS record. Retain the old Workers URL-prefix property for monitoring the move.
2. Choose **HTML tag** verification. The operator's public `GOOGLE_SITE_VERIFICATION` value is already configured under `[vars]` in `wrangler.toml`. For a different property, use the actual value supplied by its owner. The Worker inserts the escaped tag into the document head. This public verification value is not a credential. Publish changes only after approval, confirm the tag in the homepage's initial HTML, then click **Verify** in Search Console. Keep the token published for ongoing verification. If you choose Google's HTML-file method instead, put the exact supplied file in `public/` and publish it unchanged. [Ownership verification](https://support.google.com/webmasters/answer/9008080?hl=en)
3. Open **Sitemaps**, submit `https://groupnote.app/sitemap.xml`, and check the fetch status. [Sitemaps report](https://support.google.com/webmasters/answer/7451001?hl=en)
4. Use **URL Inspection** for the homepage and important occasion URLs. Run **Test live URL** to check fetchability and indexing eligibility. An indexing request is optional after publication or a meaningful update; inspecting every URL manually is not required. Use only the clean public marketing URLs, and do not repeatedly submit unchanged URLs or the same unchanged sitemap.
5. Revisit **URL Inspection** to check whether each URL is on Google and which canonical Google selected. Use the **Page indexing** report to investigate exclusions. A live test alone does not confirm indexing, and submission does not guarantee indexing or rankings. [URL Inspection](https://support.google.com/webmasters/answer/9012289/)

Search Console ownership and Google indexing require the operator's account and published pages. They have not been performed by local tests. Open Graph titles, descriptions and URLs are provided, with no dedicated social-preview image. Existing Google Fonts usage is unchanged.

### Search clarity and indexing follow-up

The homepage keeps **Little messages. Big feelings.** as its visible main heading. Its search/browser title is **Free Online Group Greeting Cards | GroupNote**, and its description explains shared signing, no accounts and PDF export. The same title and description populate Open Graph metadata. Google can generate a different search-result title or snippet. The hero explains the product in visible text, and server-rendered FAQs answer questions about free use, signing, finishing a card, printing and who can read a shared card. Each occasion page retains its distinct metadata and includes its own message-writing example. These answers reuse the existing FAQ design and native HTML disclosures, with no dependency or tracking changes.

These are content improvements, not a confirmed repair for Google's indexing decisions. On 14 November 2026, signed-in Search Console checks found no manual actions, security issues or temporary-removal requests. The sitemap reported Success with seven discovered URLs. The Crawl Stats report, last updated 11 November, showed two requests, both HTTP 200, and no host problems. Google live tests for the homepage and birthday page loaded all resources, reported no JavaScript console messages and said both pages could be indexed. The homepage's saved record still said Crawled - currently not indexed, with a last crawl on 9 November Sydney time. Other public URLs had discovered or unknown statuses. A successful fetch, a working sitemap and a live test do not guarantee indexing. No specific underlying exclusion cause was established.

After an approved release:

1. Record the deployed commit and date. Publish the Worker and assets together using the existing `npm run deploy` script. This copy update needs no D1 migration, account change or new service.
2. Check the public titles, descriptions, canonical links, sitemap and private `noindex` protections. Confirm the emotional headline and creator still work on mobile.
3. Optionally request indexing of the updated homepage once. Keep the existing sitemap submission rather than removing and resubmitting it.
4. Review the seven public URLs weekly. Record the saved last-crawl date and indexing status so you can tell whether Google has processed the release. Compare Search Console's daily impressions and clicks only after allowing for reporting delay. Never interpret position 0 with zero impressions as a real ranking.
5. If Google recrawls but still excludes a page, inspect its reported reason and compare its actual usefulness with pages answering the same search intent. Don't assume a penalty, broken hosting or a need for more keywords. Genuine links from relevant groups can support discovery; do not buy links or publish repetitive keyword pages.

Google live tests execute page JavaScript and may appear as test landing visits in the app's aggregate analytics. Use the existing browser opt-out for your own manual visits. Don't erase aggregate data to make results look cleaner.

### AI-assisted search discoverability (prepared 15 November 2026)

This upgrade adds a single server-rendered JSON-LD graph to each eligible HTTP 200 public marketing page: `WebSite`, `WebApplication` and the current `WebPage`. The application has one stable identity across all pages; the page title, description, canonical and graph URLs use `PUBLIC_SITE_ORIGIN`. Without that binding, the request origin is used for local previews. Only fixed public product information is included: the name, description, free access and a zero-price offer. No user/card content, reviews, ratings, personal details or query values are included. Valid schema.org markup is not a promise of Google rich results: Google's software-app rich-result requirements include a real rating or review, which we do not have and will not invent. [Schema vocabulary](https://schema.org/WebApplication), [Google software-app requirements](https://developers.google.com/search/docs/appearance/structured-data/software-app).

The homepage FAQ answers remote signing and supported occasions. Other answers cover one-link signing, account-free access, current plan limits, delivery, PDF export and invitation-link access. The six occasion pages provide distinct examples and guidance. Failed HTML asset responses retain `noindex` and receive no canonical or structured data.

`/robots.txt` retains `User-agent: *` and `Allow: /`, permitting Googlebot, Bingbot, OAI-SearchBot, PerplexityBot and other cooperative crawlers. Extra per-bot rules would duplicate that policy. This wildcard also permits GPTBot; this release does not change the operator's training-crawler policy. **OAI-SearchBot is for ChatGPT search; GPTBot is for model training, and permitting training is not required for search.** ChatGPT-User is for user-initiated retrieval, not automatic search discovery; robots rules may not apply to those requests. [Official OpenAI crawler documentation](https://developers.openai.com/api/docs/bots).

Private links remain `noindex, nofollow` in the HTML and response headers; they receive no canonical or JSON-LD. APIs and static fallback variants retain their existing protections. Robots allows crawling so cooperative engines can see `noindex`; this is not authentication or a guarantee against access by someone with a link. Humans and crawler agents receive the same public HTML. Query-dependent pages use `no-store`, with asset validators removed, to avoid sharing public/private indexing directives through caches. Hash-only application states are not sent to the server; existing client-side view switching sets `noindex` for creator, card and sample views.

We intentionally omit optional `llms.txt`: existing HTML and sitemap provide the useful public resources, and Google says it does not use these files for Search or its generative AI features. No hidden AI-only content or special AI ranking mechanism is introduced. Neither structured data nor crawler permission guarantees indexing, citation or recommendation, or automatically fixes **Crawled - currently not indexed**. [Google's AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).

Verification on 15 November: **62 automated tests passed**, including card/contribution/organiser and analytics fail-open/privacy regressions, all seven public routes, parseable factual structured data across configured origins, crawler/human parity, private-state isolation and unsuccessful assets. A Wrangler dry run validates the bundle without publishing. Read-only live HTTP checks verified the **previously deployed version**: all seven public pages returned 200 with indexable headers/meta, correct canonicals and server-readable FAQs; robots and the seven-URL XML sitemap passed; private/query/asset/API noindex checks passed. Simulated OAI-SearchBot, ChatGPT-User, Googlebot, Bingbot and PerplexityBot user agents received 200. Those checks do not prove requests from real crawler IP ranges are allowed. **The new JSON-LD and remote-signing FAQ are local-only until an approved deployment.**

Deployment and manual verification checklist:

1. After approval, publish Worker and assets together with `npm run deploy`. No database command, new secret or paid service is needed. This change has not been deployed automatically.
2. Fetch `/` and all six occasion URLs: expect HTTP 200, exactly one indexable robots meta tag, `X-Robots-Tag: index, follow`, the clean canonical, factual visible copy and parseable JSON-LD. Check graph URLs against `PUBLIC_SITE_ORIGIN`; test with JavaScript disabled. Verify a dummy card/key URL, `?occasion=Birthday`, `/index.html` and `/api/health` remain noindex and private HTML has no JSON-LD. Keep real organiser keys out of logs and tools.
3. In Search Console, retain the successful seven-URL sitemap. Inspect the homepage and a representative occasion page, run a live test, then compare saved crawl dates and canonical/indexing status after processing. Optionally request indexing once after publication. A passed live test is eligibility, not proof of indexing; do not repeatedly resubmit unchanged pages. The Schema Markup Validator can check vocabulary; Google's Rich Results Test may report the missing genuine review/rating for its optional app enhancement. Do not fabricate one to clear that report.
4. Cloudflare dashboard settings are **outside this repository**. For an owned custom-domain zone, choose the account and domain → **AI Crawl Control → Security**, review the intended search crawlers and their **Action** settings; **Allow** is the documented choice for access. Then inspect **Security → Events** for blocked/challenged requests and the matching WAF/bot rule. If navigation differs, use dashboard search for AI Crawl Control and Security Events. An Allow selection there does not necessarily override another WAF or bot rule. Only adjust a demonstrated blocking rule narrowly after approval; do not turn off security globally or trust a spoofable user-agent string as verification. [Cloudflare crawler controls](https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/).
5. The legacy `workers.dev` hostname is not an owned DNS zone. Its platform controls differ from the new `groupnote.app` zone. Inspect the actual available Worker/account controls; record unavailable controls as such. This code cannot override a Cloudflare edge rejection occurring before the Worker.
6. To verify **real OAI-SearchBot** access, use available Cloudflare bot/security evidence for public-path requests and verify source IPs against OpenAI's published `https://openai.com/searchbot.json` ranges. Check for 200 HTML rather than 403, 429 or a challenge; a spoofed user-agent fetch proves only that agent text is not blocked. Do not retain private URL queries, organiser keys or card contents in diagnostics or add application IP tracking for this check. Account/security settings and real crawler-IP access have not been verified by this release.

References: [Titles](https://developers.google.com/search/docs/appearance/title-link), [snippets](https://developers.google.com/search/docs/appearance/snippet), [helpful content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content), [URL Inspection](https://support.google.com/webmasters/answer/9012289), [recrawl requests](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl).

Local verification of this copy update passed all 58 automated tests and a Wrangler deployment dry run. Chrome checks verified the homepage metadata and unchanged emotional heading, five working homepage FAQs, four birthday FAQs, the existing birthday creator preset, and the creator's client-side `noindex` directive. Homepage and birthday layouts had no horizontal overflow at 320 and 375 pixels; the homepage also passed at 1365 pixels. Desktop and mobile screenshots were visually reviewed. Automated Worker tests verify initial HTML for all six occasion pages and preserve private indexing protections. Verify production separately after publishing the Worker and assets together.

## Occasion collections and card designs

The creator offers two illustrated designs for each main collection, plus the original three neutral looks for every occasion. The homepage hero shows six linked card miniatures, beside the introduction on desktop and beneath it on mobile.

| Collection | Templates |
| --- | --- |
| Farewell | New Beginnings, Best Wishes |
| Birthday | Birthday Confetti, Birthday Balloons |
| Thank you | Floral Gratitude, Warm Appreciation |
| Diwali | Festival of Lights, Golden Celebration |
| Christmas | Evergreen Christmas, Winter Wishes |
| New Year | Midnight Celebration, Golden Fireworks |

Congratulations, Get well and Just because remain in the occasion selector and use the classic looks. Diwali artwork uses diyas and rangoli-inspired ornamentation. Evergreen Christmas has pine branches and berries. Winter Wishes offers a general seasonal greeting. Both New Year designs have year-independent artwork.

### Catalogue and compatibility

`public/templates.js` is the shared catalogue imported by the browser, Worker validation and marketing renderer. Every entry has a stable ID, name, occasion, palette, suggested greeting and decorative/layout styling. Local SVG symbols in `public/card-art.svg` supply the same artwork to picker thumbnails, creation previews, finished cards and PDF exports. `public/templates.css` controls the layouts at those sizes. The frontend uses native JavaScript modules served by the existing local or Cloudflare server.

Occasion and visual appearance remain separate fields. The existing `cards.theme` TEXT column stores the selected template ID. The backend validates IDs against the shared catalogue and retains the existing fallback for unknown values. **No migration or new table is required.** The original `peach`, `sage` and `sky` IDs retain their previous card styling and stay selectable. Existing card records are never rewritten. Keep published template IDs stable to preserve future compatibility.

Selecting an occasion displays its two illustrated choices and all three classic options. Selecting a design updates the live preview and suggested greeting. Once the title receives manual input, changing occasions or templates preserves that title, including an intentionally cleared title. Recipient, organiser name and personal note are preserved during selection changes. The picker uses labelled native radio inputs with keyboard navigation, a visible focus outline and an explicit selected indicator.

The six occasion landing pages reuse the existing server-rendered marketing pages and creator. The sitemap now contains seven public URLs including the homepage. Private cards, organiser links and API responses retain their indexing protections. Existing acquisition, lifetime events, browser exclusion, campaign attribution and SELECT-only statistics continue through their existing code and tables.

### Review and deployment

Run local checks and review the designs before approving a production release.

```bash
npm test
npm run demo
# Open http://localhost:8787/diwali-card or any other occasion page
npx wrangler deploy --dry-run
```

After explicit release approval, publish the Worker and all assets together using the existing script.

```bash
npm run deploy
```

There is no production migration command for this expansion. Local browser tests use disposable databases under ignored `.dist/` folders. Screenshots and PDF exports are test evidence in that folder. The classic font stack and system handwriting-style fallback vary by platform. Browser testing uses isolated Chrome with emulated mobile viewports. Actual physical-printer output remains a manual check.

Local verification on 9 November 2026 passed all 57 automated tests and the complete isolated Chrome suite with a clean exit. Browser checks covered all twelve designs, six server-rendered landing pages without JavaScript, keyboard template selection, live previews, manual-title preservation, campaign deduplication, real clipboard sharing, independent guest persistence, organiser permissions, close/reopen and deletion. All six landing pages and twelve previews passed no-horizontal-overflow checks at 320, 375, 768 and 1365 pixels, including checks that thumbnail text stays inside the cards. All fifteen designs, including the three classic themes, exported readable one-page synthetic-fixture PDFs with organiser/sharing controls excluded. Visual PDF review led to portrait proportions for illustrated print covers, preserving the artwork. Local Wrangler checks passed for all six occasion routes, JavaScript/CSS/SVG asset types, the seven-URL sitemap, robots and private noindex headers. The final Worker dry run passed. Production release awaits explicit approval.
