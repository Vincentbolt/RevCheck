# RevCheck sector launch and validation

## Who should buy first

Sell order verification to the person accountable for margin between customer quotation and dispatch. Look for 100–500 monthly orders, repeated revisions, a commercial manager who can move an order back for correction, and finance staff who can verify actual receipts. A small manufacturer with low volume and expensive changes is also a candidate. Start with precision engineering and automotive suppliers in the same industrial cluster. Add the other profiles through the same implementation team.

| Rank | Buyer and entry channel | Why this workflow matters | Evidence of activity in India | What to measure in a pilot |
|---|---|---|---|---|
| 1 | Precision job shops through machine-tool dealers and ERP implementers | A new drawing or finish can invalidate the quote before machining starts. Very close fit with existing order records. | [EEPC](https://www.eepcindia.org/export-statistics) reports US$122.43 billion in FY26 engineering exports across the broader sector. | Margin changes reviewed before production |
| 2 | Automotive tier-two suppliers through supplier development networks | Repeated OEM releases increase revision review volume. Expect more integration work for blanket orders. | [ACMA](https://www.acma.in/pdf/Industry%20performance%202025-26.pdf) reports FY26 component turnover of US$85.9 billion. | Price differences corrected before dispatch |
| 3 | Electrical panel builders through industrial distributors | Conductor grade and specification substitutions can erase a quoted margin. Existing specification fields are reusable. | [IEEMA](https://ieema.org/industry-intelligence/industry-update/) reports FY26 growth of 12.6%. | Technical exceptions assigned before procurement |
| 4 | Carton and label converters through print suppliers | Artwork revisions can add setup costs on repeat runs. Track changes separately from basic line pricing. | [IBEF](https://www.ibef.org/industry/paper-packaging) estimates the broader paper and packaging market at US$12.9 billion in 2025. | Approved extras awaiting billing and days to invoice |
| 5 | Garment exporters through buying houses | Style, fabric and quantity changes are frequent review points. Size matrices and multi-currency reporting need more validation. | [AEPC](https://aepcindia.com/fact-sheet) reports US$15.77 billion of FY26 garment exports. | Commercial findings per 100 orders and time to resolution |

These figures describe sector activity. They do not measure attainable software revenue. The ranking weighs workflow fit and access to buyers more heavily than industry size. The product still handles supplier-side quotes, customer purchase orders and invoices. It does not interpret engineering drawings, check regulated batch compliance, manage warehousing or automate a complete accounts payable department.

## Subscription economics

| Plan | Active users | Orders | INR monthly | INR annual | USD monthly | USD annual |
|---|---:|---|---:|---:|---:|---:|
| Evaluation | 2 | 20 total over 30 days | 0 | — | 0 | — |
| Starter | 3 | 100 per calendar month | 1,350 | 13,770 | 20 | 204 |
| Professional | 10 | 500 per calendar month | 2,700 | 27,540 | 40 | 408 |
| Business | 30 | 2,000 per calendar month | 6,750 | 68,850 | 100 | 1,020 |
| Enterprise | Contract | Unlimited | Quote | Quote | Quote | Quote |

List prices exclude applicable taxes. Annual customers pay 85% of twelve monthly fees. The effective monthly revenue for annual Professional is ₹2,295. At a target gross margin of 70%, direct cost must stay below ₹688.50 per month. A planning allowance of ₹200 support, ₹120 infrastructure and ₹60 payment administration leaves ₹308.50 for document processing. Dividing by 500 orders gives about ₹0.62 per order at full use. Measure costs per page as well as per order before bundling paid OCR. These are cost ceilings, not vendor quotes. At 100 monthly Professional accounts list revenue is ₹2.7 lakh per month before discounts, cost and tax.

For customers, saving 9 hours at ₹300 per hour covers one monthly Professional fee. Test that with time logs. Count an identified discrepancy as exposure until a correction, approved invoice or collection is documented. Avoid adding the same benefit at each stage.

In the first month recruit 10 design partners with 20 closed order pairs each. Compare outcomes with their manual findings. In month two quote the published tiers and ask for payment after a supervised pilot. In month three measure renewals, median review minutes, false positives, support time and the cost of extraction. Expand through partners only if conversion and contribution margin hold. Avoid bespoke parsing work without a paid design partner.

## Operating guide

- Registration and Organisation Settings use the same five profiles. Stored legacy codes remain selectable on existing accounts. Each workspace shares the same tenant-scoped customer, quotation, order, discrepancy, approval and invoice records. Field labels adapt, while exports and API keys retain their existing names.
- A dashboard shortcut opens an existing report for each sector. A saved price rule takes precedence over the default. Automatic unit-price findings start above 0.5% in precision, 0.25% in automotive, electrical and packaging, and 1% in textiles. These are editable starting points. Confirm them with customers before use.
- Order entry can split English customer notes and suggest a reviewer for each instruction using the existing browser classifier. It requires no provider key or model API fee. Review ambiguous notes manually. No amount, acceptance or payment is decided by the classifier.
- Run Flyway through V8. Retain V3 checksums, plan IDs, existing invoice totals and recorded payments. V8 applies the new price list to future billing. Confirm any existing agreements before wider rollout. Legacy issued invoices are exempt from the new overdue rule. Plan changes on active paid accounts are scheduled for renewal. A new paid subscription immediately issues an invoice on 15-day terms. Users above a new seat cap remain attached. Adding seats or downgrading requires capacity.
- Enable INR payment links only with RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET in the server environment. Subscribe to payment_link.paid at /api/v1/webhooks/payments/razorpay. Disable PAYMENTS_DEV_MODE outside development. Validate test-mode creation, settlement, duplicate delivery and expiry before enabling live acceptance. No automatic debit mandate is created. Stripe handling covers signed settlement events for externally created sessions.
- Run the sector browser tests against disposable PostgreSQL with registration enabled, email verification disabled, and a local Vite development server. Set REVCHECK_LOCAL_QA=1 and E2E_BASE_URL=http://127.0.0.1:5173. The private demonstration host deliberately restricts registration and exposes demonstration workflows.
