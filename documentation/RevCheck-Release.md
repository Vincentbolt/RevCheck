# RevCheck | Customer demonstration and release assessment

2 January 2027 · Review candidate based on deployment/phase-2 at a3f4bf9. The scope is prepared code and local verification. No live tenant, subscription or deployment was changed.

## What a prospect should understand

RevCheck helps a supplier answer three questions. Did the buyer order what we quoted? Who agreed to the extra work? Did that charge reach an invoice and a recorded payment? Start with the sales or estimating lead who accepts orders and the finance manager who reconciles them. A good pilot uses repeat orders, identifiable changes and someone responsible for the final bill.

Keep the existing ledger. [TallyPrime](https://help.tallysolutions.com/sales-order-outstandings/) documents sales order outstanding reports. [Bourne](https://www.usebourne.com/solutions/manufacturing/purchase-order-review/) documents customer PO review against offers. RevCheck's demonstration follows a reviewed difference through a costed change, invoice check and payment record. The comparison makes no claim of exclusive functionality, accuracy advantage, faster processing or competitor omissions.

Use ten representative orders with the prospect's permission. Measure total reviewer minutes including corrections, unsupported matches, confirmed price differences, approved extras missed on draft invoices and subsequent cash receipts. Match receipts to the original change before claiming recovery. Do not add a price alert, protected margin and cash from the same event. Compare like currencies and deduct subscription and implementation costs. A ₹7,500 alert by itself proves no savings.

## What changed

The public page retains the hero, typography, palette, navigation, existing animation and recorded walkthrough. The sector view adds a collapsible, explicitly illustrative review queue. The selected example follows the visitor into the walkthrough and preselects registration. An expandable comparison, a before-and-after explanation, trial details and a measurement prompt give buyers a way to evaluate fit. The recording remains a precision example. The other sectors use labelled illustrations.

The existing React application, Spring services, PostgreSQL schema, organization roles and verification engine remain shared. The release adds trial reminder state through Flyway V9, trial dates and days remaining in subscription usage, currency breakdowns on the dashboard, a review flag in recovery and ROI, a batch invoice endpoint and two opt-in events. No new external AI provider is required.

| Delivery period | Work | Status | Customer impact and limits |
|---|---|---|---|
| 1–30 | Unit conversion and financial checks | Partial | Common length and weight units use matching quantity and inverse price bases. Unknown packs and ambiguous repeats need confirmation. Saved customer pack ratios and a release allocation ledger remain open. |
| 1–30 | Review rules | Completed | Missing technical values get a review finding. A positive absolute price threshold works alongside the percentage tolerance. A zero reference price requires review. |
| 1–30 | Financial reports | Partial | Separate currency groups and withhold unsafe combined ROI and recovery totals. Historical benefit rows lack reliable currency metadata. No FX conversion or global duplicate-event ledger. |
| 1–30 | Permissions and operational controls | Partial | Approval required before production updates, range checks on progress, required buyer approval reference, plan checks on Tally imports and restricted integration destinations. A reference is operator-entered evidence. Independent buyer authentication and comprehensive separation of duties remain open. |
| 31–60 | Invoice imports | Partial | POST /api/v1/invoices/tally/batch previews and confirms up to 20 mapped CSVs totalling 500 KB, with different orders and invoice numbers. A stale confirmation rolls back the batch. Saved arbitrary mappings and bulk quote/PO imports remain open. |
| 31–60 | Change-to-invoice automation | Partial | Explicit CHANGE_APPROVED and CHARGE_MISSING subscriptions enqueue identifiers in the existing signed outbox. Receiving system delivery, credit notes, final-billing allocation and reconciliation across partial releases need more work. |
| 31–60 | One exception view and external approvals | Pending | Existing review and change records remain separate. Time-limited buyer approval links and an integrated evidence timeline are still needed. |
| 61–90 | Registration, trial and upgrade | Partial | New evaluations last 15 days with two users and 20 orders total. Existing trial dates are retained. In-app owner/admin reminders use three-day and one-day milestones and expiry. Validate the scheduled sweep and external communications in staging. |
| 61–90 | Five-sector experience | Partial | Five profiles, themed examples, sample buyers, products, changes and invoices. Industry-specific structured checks beyond the shared fields remain open. |
| 61–90 | Customer presentation | Completed | Existing style, interactive walkthrough, trial messaging, measured comparison and a 12-minute demonstration below. |
| 61–90 | QA and rollout | Partial | Local validation below. Staging, operational recovery, performance under load, live billing, browser compatibility and production approval remain open. |
| Later | Enterprise capabilities | Pending | Prioritise traceable partial billing, buyer evidence and saved mappings before SSO, provisioning, BOM comparison, variant matrices or additional ERP connectors. |

## Five ways to demonstrate the same workflow

Each example is illustrative. Use an isolated Professional workspace or a guided paid-feature demo for the full journey. In a free workspace stop after verification. The sector examples describe review decisions and are not automatic industry certifications.

| Sector and buyer | Compare | Decision to demonstrate |
|---|---|---|
| Precision engineering · estimator | Spindle housing bore ±0.05 vs ±0.01 mm | Confirm the required tolerance and cost of inspection before release. |
| Automotive components · sales manager | 500 gears at ₹420 vs ₹405 | Review ₹7,500 of potential exposure and request a corrected PO or document the concession. |
| Electrical equipment · engineering lead | Aluminium vs copper busbar | Verify the conductor grade and obtain revised costing. No automatic BOM assessment is promised. |
| Packaging · commercial manager | Artwork v3 vs v4 | Confirm proof revision and obtain agreement for extra plate charges. A separate 20,000-carton rate drop from ₹5 to ₹4.96 is ₹800 even though it is below 1%. |
| Apparel and textile exports · merchandiser | Jersey 180 vs 220 GSM | Review the material specification and price before cutting. Keep export currencies separate. |

## Guided demonstration in 12 minutes

1. **0–2 minutes** — Ask who accepts price changes. Open the matching industry, expand the review queue and show how the selection carries to the walkthrough. Identify the examples as sample data.
2. **2–4 minutes** — In a disposable workspace use a sample buyer and an accepted quote for 100 parts at ₹100 each. Enter a linked PO for 100 at ₹95. Confirm both use PCS and INR, with no taxes or discounts for this exercise.
3. **4–6 minutes** — Verify and compare ₹10,000 with ₹9,500. Ask who can accept the ₹500 shortfall. Record the review rationale and submit the order. Finish any routed approvals before updating production.
4. **6–8 minutes** — Record an additional inspection. Cost it, complete internal review, and record a sample approval reference for the agreed additional price. Explain the distinction between an internal note and an authenticated buyer signature.
5. **8–10 minutes** — Show an invoice omitting the approved extra on a sample order. Check the gap, then use a separate prepared order with a correctly billed extra to demonstrate settlement. Record a part payment and the remaining balance. Never enter a simulated payment on a live customer order.
6. **10–12 minutes** — Revisit the dashboard and recovery records. Explain why detected exposure and verified benefit differ. Invite the buyer to try one historical order. Agree a review date and a baseline metric.

## Commercial terms

| Plan | Monthly India | Annual India | Seats | Order allowance |
|---|---:|---:|---:|---|
| Evaluation | Free for 15 days | — | 2 | 20 total |
| Starter | ₹1,350 | ₹13,770 | 3 | 100 monthly |
| Professional | ₹2,700 | ₹27,540 | 10 | 500 monthly |
| Business | ₹6,750 | ₹68,850 | 30 | 2,000 monthly |
| Enterprise | By agreement | By agreement | Contract | Contract |

Annual list price equals 12 monthly fees less 15%, before tax. The evaluation covers document and quotation checks. Starter adds change management and approvals. Professional adds reconciliation, custom rules and webhooks. Business adds scheduled reports and the existing assistant. Subscription records use invoice terms. Creating a billing record is distinct from collecting funds.

## Customer outreach

Use after the public trial route and registration emails are verified. Both messages invite a reply. No customer messages were sent.

### Email

**Subject — Did the customer’s last change make it onto the invoice?**

Hello,

A lower price on a purchase order or an extra inspection agreed by email can be easy to miss when sales, operations and finance work from different documents.

RevCheck compares a customer’s order with your accepted quotation and shows what needs review. Your team can record agreed changes and, on Professional, check whether those charges reached the invoice.

Would you like a 12-minute walkthrough using a sample order from your industry? We can then set up a 15-day free trial for two people to check up to 20 orders. No card is required.

Reply with a suitable time and the kind of order you’d like to see.

The RevCheck team

### WhatsApp

Hi, this is the RevCheck team. We help suppliers catch price and specification changes between quotes and customer POs, then follow approved extras through to invoicing. Would you like a 12-minute demo for your industry? You can try order verification free for 15 days with up to 20 orders. Reply “Demo” and we’ll arrange a time.

## Deployment decision and controls

**Suitable for a supervised demonstration on an isolated staging system. Hold public launch.** The current Render demo is intentionally restricted. This work does not change the live service or its registration policy.

1. Branch from the reviewed deployment revision. Back up the database and files, restore a copy in staging and rehearse migration and recovery there. V9 adds a nullable milestone field and a partial trial index. It leaves prior end dates intact. Existing sample organizations are skipped by the seeder.
2. In an isolated demo database only, enable DEMO_SEED and use the sample profiles. Never enable seed accounts or distribute known demo passwords on a public instance. Use DEMO_SEED=false, DEMO_GENERATE_SAMPLES=false and production authentication, mail, storage, TLS and secret settings for customer data.
3. Keep PRIVATE_DEMO and the build-time VITE_PRIVATE_DEMO consistent. Keep both true on the restricted demo. For an independent public trial build both must be false. Test the actual verification email, expiry, subscription access and invoice collection before outbound promotion. Changing a build flag alone does not open registration.
4. Set REVCHECK_INTEGRATION_HOSTS to a comma-separated list of exact trusted HTTPS hostnames before enabling any existing REST or webhook destinations. An empty list blocks outbound traffic. No redirects, credentials in URLs or alternate ports. Review DNS ownership and enforce network egress restrictions. Test both signed events with a controlled receiver. Deduplicate on delivery ID. Existing wildcard subscriptions do not opt in to the new events.
5. Verify one billing scheduler and one delivery worker first. Measure backlog, failed deliveries, slow queries, lock time and memory during imports. Review multi-instance delivery claims and job coordination before scaling out. The trial sweep locks trial subscriptions, so load-test this path with realistic tenant counts.
6. Rehearse buyer review, permission denial, paid feature activation, reminder scheduling, webhook failure and retry, and a rollback on the staging copy. If the release fails, stop writes and jobs, revert frontend and service together, check Flyway validation on the previous binary and restore the tested backup if required. Reconcile any invoices or payments created after the backup before reopening.
7. Recheck Windows and macOS browsers, iOS Safari and Android on actual devices, accessibility, a real mapped Tally export and representative multilingual scans. Verify external mail, payment settlement, AI provider handling and retention with the configured providers. No real funds, customer communications or external business documents were used in local QA.

## QA evidence

Local Java 21, Spring Boot, PostgreSQL 17, Vite and Chromium with disposable organizations. Public registration ran with local email logging. Test outcomes below describe this candidate only.

| Area | Scenario and expected outcome | Observed result | Status |
|---|---|---|---|
| Build | Backend package, TypeScript, production public and restricted builds | Package and both builds succeeded. 64 backend and 33 frontend tests passed. | Passed |
| Schema | Apply migrations to a blank database, then populate sample organizations | Nine migrations applied. One seed run produced 32/4/4/2/1 invoices and 17/2/2/2/1 changes across precision, packaging, textiles, electrical and automotive respectively. No seed skips. | Passed |
| Financial integrity | Equivalent 1 km at ₹20,000 and 1,000 m at ₹20 must agree. Unknown packs and split lines need confirmation. | No invented amount in tested cases. The ₹800 packaging threshold triggered at equality and stayed quiet at ₹801 with 1% tolerance. | Passed |
| Order control | Block production before approval and reject progress over 100%. Complete at 100%. | HTTP 409 and 400 respectively. Valid 45% progress persisted in the response and completion returned 100%. | Passed |
| Trial | Verify registration, countdown and restricted actions | 15 days and 20 orders returned. Free batch request returned 403. A time-shifted expired trial returned zero days and order creation returned 402. Reminder unit test covered repeated sweeps, recipients and expiry with mocked repositories. | Passed |
| Billing | Check annual discount, paid activation and scheduled plan changes | Professional billing records showed ₹2,700 monthly or ₹27,540 annually. No live payment made. | Passed |
| Recovery | Exercise change, waiver, invalid approval, invoice, tax, duplicate guards, partial payment, replay and final settlement | Tested precision case reached settlement. Approval without a reference failed. | Passed |
| Reporting | Submit INR and USD orders, request all available Business reports | Separate amounts, withheld mixed ROI and recovery totals, 18 report endpoints responded. Report rows were not independently reconciled for every field. | Passed for scope |
| Integrations | Confirm a stale batch then retry with valid evidence. Inspect two opted-in event records. | Stale confirmation returned 409, subsequent confirmation succeeded. Outbox recorded both event types using a test-only destination. No external delivery attested. | Passed for scope |
| Operations | Check email delivery, real customer payment, receiver signatures, restore, multi-user load, mobile hardware | Requires configured staging infrastructure and provider test accounts. | Pending |

The initial browser checks exposed obsolete price, button and theme selectors, a missing cross-tab theme update and a server startup race. The tests now use the active controls and explicitly open the folded verification menu. Earlier runs against a server whose packaged JAR was being replaced showed HTTP 500 responses. The isolated rerun used an immutable copy. Do not replace a running JAR in place.

**Final browser run — 34 passed, 0 failed in 2.3 minutes.** This included 21 navigation links, keyboard and reduced-motion sector examples, demo video playback and seeking, retry of a deliberately failed upload, theme persistence, buyer and reviewer scenarios, tested tenant boundaries, public pages from 320 to 1440 CSS pixels and five quote-to-order flows. Only precision received the full lifecycle test. These are functional tests, not a throughput benchmark or a complete security review.

Reproduce in an isolated test checkout with the repository's normal build dependencies. Run Maven package from backend and npm run typecheck, npm test and npm run build from frontend. Build again with VITE_PRIVATE_DEMO=true. For browser tests use the public Vite development server on 127.0.0.1:5173, local API and PostgreSQL, DEMO_SEED=true, EMAIL_MODE=log, REVCHECK_LOCAL_QA=1, E2E_BASE_URL=http://127.0.0.1:5173 and REVCHECK_INTEGRATION_HOSTS=hooks.example.invalid. Wait for seed completion before running the Playwright suite. Never run these write tests against a customer database.
