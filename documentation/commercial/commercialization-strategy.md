# RevCheck — Commercialization Strategy
> The [sector release](sector-release.md) supersedes the earlier revenue, margin and acquisition projections below. Use the new cost ceilings for current pricing.


**Date:** 2026-12-30. **Status:** planning model. Every number in this document is an **estimate** built on the assumptions stated next to it. Assumptions marked **Verified** were read from the cited source on 2026-12-30; everything else is a RevCheck planning assumption to be replaced with measured data.

**Notation:** currency is Indian rupees (₹) or US dollars (US$). Where a conversion is needed the model assumes **₹88 = US$1 (assumption, not verified)**. The India and US list prices do not follow any single exchange rate: ₹1,350 against $20 implies about ₹50 per US dollar, so the India prices are regional pricing, not converted prices.

---

## 1. Pricing validation approach

### 1.1 Current list prices (from the product brief)

| Plan | Orders per month | India (₹/month) | US ($/month) | ₹ per order | $ per order |
|---|---|---|---|---|---|
| Free evaluation | 20 orders in total | 0 | 0 | — | — |
| Starter | 100 | 1,350 | 20 | 13.5 | 0.20 |
| Professional | 500 | 2,700 | 40 | 5.4 | 0.08 |
| Business | 2,000 | 6,750 | 100 | 3.375 | 0.05 |
| Enterprise | Custom | Custom | Custom | — | — |

### 1.2 Reference points (Verified 2026-12-30)

| Product | Published price | Basis | Source |
|---|---|---|---|
| KanchanFlow Starter | $39 per user per month ($32 annual) | Per user | [KanchanFlow pricing](https://kanchanflow.com/pricing) |
| MRPeasy Starter | $49 per user per month | Per user | [MRPeasy pricing](https://www.mrpeasy.com/pricing/) |
| Odoo Standard | US$16.90 per user per month billed yearly | Per user | [Odoo pricing](https://www.odoo.com/pricing) |
| Dynamics 365 Business Central Premium | $110.00 per user per month, paid yearly | Per user | [Microsoft](https://www.microsoft.com/en-us/dynamics-365/products/business-central/pricing) |
| Conexiom, Esker, Workist, Offhand | No public price; sold by quote | Per customer pack or document volume | [Competitor comparison](competitor-comparison.md) |

**Reading of the market:** per-user pricing is the ERP norm; order-automation specialists price by document volume and do not publish prices. RevCheck's per-order packaging is closer to the specialists' logic, and its entry price is far below theirs.

### 1.3 Validation plan (first 90 days)

| Step | Method | Decision it informs |
|---|---|---|
| 1. Willingness-to-pay survey | Van Westendorp questionnaire with at least 30 buyers who match the ICP (India 20, export markets 10) | Whether $20 / $40 / $100 sits inside the acceptable range |
| 2. Anchor test | Present pricing next to the hours-saved value from the prospect's own order volume | Whether the buyer frames RevCheck as a cost saving or as software |
| 3. Live price test | Split inbound leads between the current Starter price and a 20% lower price for eight weeks | Price elasticity at the entry tier |
| 4. Packaging test | Offer half of the prospects a per-user alternative (for example ₹2,000 per user per month) | Whether per-order or per-user pricing converts better |
| 5. Pilot-to-paid tracking | Record conversion and chosen tier for every 30-day pilot | Whether the free evaluation and pilot are doing their job |
| 6. Annual-plan test | Offer 15% off on annual prepayment to half of the closers | Cash-flow and churn effect of annual billing |
| 7. Regional review | Compare realised revenue per order in India and abroad | Whether the ₹50-per-dollar relationship should hold |

**Decision rule (estimate):** keep the list prices if pilot-to-paid conversion is at least 40% and fewer than a third of lost pilots cite price. Re-price only after 30 paid tenants.

---

## 2. AI operating cost per order (estimate)

### 2.1 Inputs

| Input | Value | Basis |
|---|---|---|
| Document set size | 15, 25 and 40 pages (low, mid, high) | Product brief: 15–40 pages |
| Input tokens per page | 1,000 | Assumption: text extraction or image reading at typical resolution; to be measured |
| Validation-pass input per order | 6,000 tokens | Assumption: system prompt, rules and extracted data |
| Output tokens per order | 4,000 | Assumption: structured result with evidence per discrepancy |
| Retry overhead | +20% | Assumption for failed parses and re-runs |
| Token prices (US$ per 1M tokens, input / output) | gpt-6-luna $0.10 / $0.50; gpt-6.1-terra $1.00 / $5.00; gpt-6.2-sol $2.00 / $10.00 | **Verified 2026-12-30** on the OpenAI API pricing page (standard tier, requests up to 272k input tokens) ([OpenAI](https://platform.openai.com/docs/pricing)) |
| Batch discount | 30% (2-hour window) or 40% (8-hour window) below standard | **Verified** on the same page; applies to eligible background requests |

Input tokens per order = pages × 1,000 + 6,000.

### 2.2 Cost per order (US$)

| Document set | Input tokens | gpt-6-luna | gpt-6.1-terra | gpt-6.2-sol |
|---|---|---|---|---|
| 15 pages | 21,000 | $0.0049 | $0.049 | $0.098 |
| 25 pages | 31,000 | $0.0061 | $0.061 | $0.122 |
| 40 pages | 46,000 | $0.0079 | $0.079 | $0.159 |

**Recommended routing (estimate):** run 80% of orders on the small model and 20% (exceptions, poor scans, drawings) on the mid model. Blended cost for a 25-page set: 0.8 × $0.0061 + 0.2 × $0.061 = **$0.017 per order** (about ₹1.50).

### 2.3 AI cost as a share of revenue

| Plan | Revenue per order | Blended routing | Mid model only | Large model only |
|---|---|---|---|---|
| Starter (US pricing) | $0.99 | 1.7% | 6.2% | 12.3% |
| Professional (US pricing) | $0.50 | 3.4% | 12.2% | 24.4% |
| Business (US pricing) | $0.30 | 5.7% | 20.3% | 40.7% |
| Starter (India pricing) | about $0.57 | 3.0% | 10.7% | 21.5% |
| Professional (India pricing) | about $0.30 | 5.8% | 20.7% | 41.4% |
| Business (India pricing) | about $0.17 | 10.0% | 35.9% | 71.8% |

**Implications**

- On India pricing, Business-tier customers processed entirely on a large model would consume most of their subscription in tokens. Model routing and prompt caching are therefore margin controls, not engineering details.
- A free evaluation (20 orders) costs about $0.34 at blended routing and about $1.22 on the mid model: cheap enough to give away without qualification.
- Not modelled: image handling for drawings, embedding costs and AI-provider retries above the 20% allowance. Measure these in the first 50 pilots.

---

## 3. Infrastructure cost per tenant (estimate)

### 3.1 Unit prices (Verified 2026-12-30)

| Item | Price | Source |
|---|---|---|
| Virtual server, 2 GB memory | $12 per month | [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/) |
| Virtual server, 4 GB memory | $24 per month | Same |
| Virtual server, 8 GB memory | $44 per month | Same |
| Managed database, high availability, 2 GB | $60 per month | Same |
| Managed database, high availability, 8 GB | $230 per month | Same |
| Managed database, high availability, 32 GB | $980 per month | Same |
| Object storage | $0.0185 per GB-month; class A operations $4.50 per million; class B $0.36 per million; egress free | [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) |
| Transactional email | $0.16 per 1,000 emails (Essentials plan, first volume tier) | [Amazon SES pricing](https://aws.amazon.com/ses/pricing/) |
| Monitoring | Free tier: $0, 10k active series; Advanced: $19 per month plus usage | [Grafana Cloud pricing](https://www.grafana.com/pricing/) |

Notes: the R2 page states that new subscribers pay $0.0185 per GB-month from 1 January 2027. Amazon S3 list prices could not be read from its page (rendered in the browser), so R2 is used as the priced storage option.

### 3.2 Monthly infrastructure by scale

| Line item | 10 tenants | 100 tenants | 1,000 tenants |
|---|---|---|---|
| Application servers | 2 × $12 = $24 | 3 × $24 = $72 | 8 × $44 = $352 |
| PostgreSQL (high availability) | $60 | $230 | $980 + $490 read replica = $1,470 |
| Object storage (assumed 2, 3 and 4 GB per tenant) | $0.4 + $0.5 operations = $1 | $5.6 + $18 operations = $24 | $76 + $60 operations = $136 |
| Email (assumed 500, 1,500 and 2,000 emails per tenant) | $0.8 | $24 | $320 |
| Monitoring and logging | $0 (free tier) | $55 | $250 |
| Backups, restore tests, disaster recovery | $5 | $30 | $300 |
| Network, TLS, secrets, WAF | $1 | $20 | $100 |
| **Total per month** | **about $92** | **about $455** | **about $2,928** |
| **Per tenant per month** | **about $9.2 (₹810)** | **about $4.6 (₹400)** | **about $2.9 (₹255)** |

Assumption: infrastructure is shared across tenants (multi-tenant deployment), so the per-tenant cost falls with scale. A dedicated deployment per Enterprise customer would be priced separately.

---

## 4. Customer acquisition cost model (estimate)

### 4.1 Funnel assumptions

| Stage | Conversion | Per 100 targeted contacts |
|---|---|---|
| Targeted contacts (LinkedIn, email, WhatsApp, phone) | — | 100 |
| Positive reply | 12% | 12 |
| Demo or technical call | 40% of replies | 5 |
| Pilot or evaluation started | 60% of demos | 3 |
| Paid subscription | 40% of pilots | 1.2 |

About 83 targeted contacts produce one paying customer.

### 4.2 Cost per acquired customer

| Motion | Time per customer | Loaded cost | Tools and lists | CAC |
|---|---|---|---|---|
| Founder-led (India) | 13.5 hours (3.5 h prospecting, 6 h selling, 4 h onboarding) at ₹2,500 per hour | ₹33,750 | ₹1,500 | **about ₹35,000 ($400)** |
| Hired sales development rep plus account executive | Two paying customers per rep per month; rep and share of account executive cost ₹1,20,000 per month | ₹60,000 per customer | ₹5,000 | **about ₹65,000 ($740)** |
| Partner referral (ERP implementer, consultant) | Partner commission of 15% of first-year revenue | About ₹20,800 on an India ACV of ₹1.39 lakh | ₹2,000 | **about ₹22,800 ($260)** |

### 4.3 Customer acquisition cost payback

At an India ARPA of ₹11,549 and an 84% gross margin, monthly gross profit per customer is about ₹9,700. Payback: founder-led about 3.6 months; hired-sales motion about 6.7 months; partner about 2.4 months.

---

## 5. Expected contract value (ACV) and lifetime value (LTV)

### 5.1 Plan-mix assumption

50% Starter, 35% Professional, 15% Business (estimate). No Enterprise revenue is assumed in year one.

| Measure | India pricing | US pricing | Blended (70% India, 30% export) |
|---|---|---|---|
| Average revenue per account per month (ARPA) | ₹11,549 | $226.5 (₹19,932) | ₹14,064 |
| Annual contract value (ACV) | ₹1,38,588 | $2,718 (₹2,39,184) | ₹1,68,767 |

### 5.2 Lifetime value

LTV = ARPA × gross margin × average customer lifetime. Average lifetime = 1 ÷ monthly logo churn.

| Monthly logo churn | Lifetime | India LTV | LTV ÷ CAC (founder-led, ₹35,000) | LTV ÷ CAC (hired sales, ₹65,000) |
|---|---|---|---|---|
| 2.0% | 50 months | ₹4.85 lakh | 13.9 | 7.5 |
| 2.5% | 40 months | ₹3.88 lakh | 11.1 | 6.0 |
| 4.0% | 25 months | ₹2.43 lakh | 6.9 | 3.7 |

Target: hold monthly churn at or below 2.5% so that LTV ÷ CAC stays above 6 even under the hired-sales motion. Expansion revenue (order-volume upgrades) is excluded from LTV, which makes these figures conservative if net revenue retention is positive.

---

## 6. Gross margin model (estimate)

Per paying tenant per month, India pricing, steady-state mix of 525 orders:

| Cost line | 10 tenants | 1,000 tenants |
|---|---|---|
| Revenue | ₹11,549 | ₹11,549 |
| AI processing (525 orders × about $0.017, with some large-model use; assumed $8 to $12) | ₹880 | ₹880 |
| Infrastructure | ₹810 | ₹255 |
| Support staff | ₹770 | ₹770 |
| **Cost of goods sold** | **₹2,460** | **₹1,905** |
| **Gross profit** | ₹9,089 | ₹9,644 |
| **Gross margin** | **79%** | **83%** |

Support assumption: 1.8 support hours per paying tenant per month (including free-evaluation users), one support engineer per 100 paying tenants at a loaded ₹70,000 per month.

For US-priced customers served from the same support team, gross margin is about 88–90%. The lever that moves margin most is AI routing: moving a tenant from blended routing to mid-model-only processing adds about ₹385 per month in AI cost.

---

## 7. Break-even analysis (estimate)

### 7.1 Monthly cost base for a small team (India)

| Line | Monthly cost |
|---|---|
| Two founders (modest draw of ₹1.5 lakh each) | ₹3,00,000 |
| Two engineers (loaded) | ₹3,00,000 |
| One support and onboarding engineer | ₹70,000 |
| Infrastructure, AI and software tools | ₹1,00,000 |
| Accounting, legal, insurance, travel | ₹80,000 |
| **Total** | **₹8,50,000** |

### 7.2 Break-even

| Scenario | Revenue needed (cost ÷ 84% margin) | Paying tenants at India ARPA | Paying tenants at blended ARPA |
|---|---|---|---|
| Small team as above | ₹10,11,900 per month | 88 | 72 |
| Plus market-rate founder salaries (+₹4,00,000) | ₹14,88,100 per month | 129 | 106 |

In units sold: 88 tenants at the assumed mix means about 44 Starter, 31 Professional and 13 Business subscriptions. If the mix skews to Starter only, about 202 Starter tenants are needed for the same revenue.

### 7.3 Path to break-even (estimate)

| Tenants | Monthly revenue (India ARPA) | Monthly gross profit | Surplus or shortfall against ₹8,50,000 |
|---|---|---|---|
| 10 | ₹1.15 lakh | ₹0.97 lakh | −₹7.53 lakh |
| 50 | ₹5.77 lakh | ₹4.85 lakh | −₹3.65 lakh |
| 88 | ₹10.16 lakh | ₹8.54 lakh | about break-even |
| 150 | ₹17.32 lakh | ₹14.55 lakh | +₹6.05 lakh |

---

## 8. Sales cycle expectations (estimate)

| Segment | Typical deal | First meeting to signature | Main delay |
|---|---|---|---|
| Micro and small (under 50 employees, owner decides) | Starter | 2–4 weeks | Owner bandwidth; a pilot that nobody reviews |
| Small and midsize (50–200 employees) | Starter to Professional | 1–2 months | Waiting for a real order set to test; finance sign-off |
| Mid-market (200–500 employees, group companies) | Professional to Business | 3–6 months | IT security review; ERP integration questions |
| Enterprise and listed groups | Business or Enterprise | 6 months or more | Procurement, data-residency and vendor onboarding |

Target: median 30 days from first demo to first paid month in the micro and small segment.

---

## 9. Customer onboarding plan

| When | Step | Owner | Success measure |
|---|---|---|---|
| Day 0, minute 0 | Sign-up; guided product tour | Customer | Account created |
| Day 0, first 30 minutes | Upload one past order set (quotation plus PO) | Customer | First discrepancy report with evidence |
| Day 1 | Upload two more historical order sets; RevCheck sends a baseline summary | Customer, with support on WhatsApp | Baseline report delivered |
| Days 2–3 | Configure rules: price tolerance, quantity tolerance, term checks, approval routing; invite team members | Support | Rules active; two or more active users |
| Days 4–14 | Live use on incoming orders; weekly check-in | Customer | Every new order processed |
| Day 14 | Review: discrepancies found, money protected, hours saved | Support | ROI dashboard shows measured values |
| Day 21 | Convert to paid; choose plan by order volume | Sales | Paid subscription |
| Day 30 | Onboarding close-out; agree a quarterly review for Professional and Business | Support | Onboarding checklist complete |

**Time-to-value goal:** a new user sees a verified discrepancy on their own documents within 30 minutes. This is the single most important onboarding metric.

---

## 10. Retention strategy

| Lever | Tactic | Target |
|---|---|---|
| Visible weekly value | Automated "money protected this week" digest with the amount and the orders involved | Open rate above 60% (estimate of a healthy level) |
| ROI dashboard | Tenant-visible record of discrepancies caught, margin protected and hours saved | Reviewed in every renewal conversation |
| Expansion in the natural unit | Orders grow with the customer; prompts at 80% of plan volume | Net revenue retention of 105% or more |
| Annual plans | 15% off on annual prepayment | 40% of new customers on annual plans |
| Operational habit | RevCheck in the approval route for every order and change | Weekly active use in 80% of paying tenants |
| Trust | Data export, clear AI-provider policy, role-based access, audit trail | No security-related churn |
| Service | WhatsApp and email support in the customer's time zone; named contact for Business | First response within four working hours |

Early-warning signals for churn: no orders processed for 14 days; a single user account; pilot that never reviewed the baseline report; owner rather than commercial manager as the only contact.

---

## 11. International expansion sequencing (estimate)

| Phase | Markets | Why this order | Entry route | Prerequisite |
|---|---|---|---|---|
| 1 (months 1–6) | India: Tamil Nadu, Pune, Ahmedabad, Rajkot, Bengaluru | Dense Tier 1 clusters; regional pricing; founder-led sales is affordable | Direct outreach; industry associations; ERP implementers | None |
| 2 (months 6–12) | UAE and Singapore | Regional hubs with many India-linked owners; English-language documents; USD pricing | Remote demos; partners such as ERP implementers and accountants serving Indian-owned firms | Case studies from India; data-processing terms |
| 3 (months 12–18) | United Kingdom, Australia, Canada | English-language documents; established small-manufacturer bases | Inside sales; accounting and ERP partners; customer referrals | Two export reference customers |
| 4 (months 18–30) | Germany | Large precision and machinery base | Local partners only | German-language document support; data-residency option |
| 5 (months 24+) | United States | Largest but most contested market | Partner-led; target suppliers of large OEMs | Proven integrations; security review readiness |

Across all phases, the first targets are precision machining, metal fabrication, industrial machinery and electrical components, followed by automotive components.

---

## 12. Twelve-month go-to-market plan (targets are estimates)

### Quarter 1 (months 1–3): prove the problem is worth paying for

- Focus: Coimbatore, Rajkot and Ahmedabad clusters; 600 targeted contacts.
- Actions: 15 pilots; weekly product feedback loop; publish three anonymous case notes; baseline metrics on AI cost and accuracy.
- Targets: 10 paying tenants; 40 free evaluations started; 15 pilots; month-3 MRR about ₹1.15 lakh; first discrepancy seen within 30 minutes for 80% of new tenants.

### Quarter 2 (months 4–6): make acquisition repeatable

- Focus: add Chennai, Hosur, Pune and Bengaluru suppliers; begin UAE and Singapore conversations.
- Actions: standard outreach sequences; ERP export to Tally, Zoho Books and ERPNext via CSV; hire one support engineer; set up the ROI digest.
- Targets: 35 paying tenants in total (about 8 new per month); month-6 MRR about ₹4.0 lakh; pilot-to-paid conversion 40% or more; monthly churn below 2.5%.

### Quarter 3 (months 7–9): add partners and the first export customers

- Focus: two ERP implementation partners; first 10 export tenants in the UAE and Singapore.
- Actions: partner programme with a referral fee; security pack (data-processing terms, sub-processor list); approval routing and invoice reconciliation demonstrated live.
- Targets: 80 paying tenants; month-9 MRR about ₹9.2 lakh; 10 export tenants; two active partners.

### Quarter 4 (months 10–12): reach operating break-even

- Focus: United Kingdom and Australia pilots; order-volume upgrades among existing tenants.
- Actions: annual plans; Business-tier features (multi-entity, audit trail, SLA); first Partner-sourced deals.
- Targets: 150 paying tenants; month-12 MRR about ₹17.3 lakh (about ₹2.1 crore annualised); 25 export tenants; gross margin 83% or more; break-even passed at about 88 tenants.

### Quarterly scorecard

| Metric | Q1 | Q2 | Q3 | Q4 |
|---|---|---|---|---|
| Paying tenants (end of quarter) | 10 | 35 | 80 | 150 |
| Export tenants (end of quarter) | 0 | 2 | 10 | 25 |
| MRR at quarter end (₹ lakh) | 1.15 | 4.0 | 9.2 | 17.3 |
| Pilot-to-paid conversion | 30% | 40% | 45% | 45% |
| Monthly logo churn | under 3% | under 2.5% | under 2.5% | under 2% |
| CAC (₹) | 35,000 or less | 40,000 or less | 45,000 or less | 50,000 or less |
| LTV ÷ CAC | 8 or more | 8 or more | 8 or more | 8 or more |
| Active partners | 0 | 0 | 2 | 4 |

These targets follow from the funnel, pricing and churn assumptions above. If measured churn or conversion differs, re-run Sections 4–7 before changing spend.

---

## 13. Key risks to this model

| Risk | Effect | Mitigation |
|---|---|---|
| Token costs exceed the estimate on drawings and scans | Gross margin falls, especially on India Business pricing | Measure tokens per order in every pilot; cache prompts; route by document type |
| Conversion below 40% from pilot to paid | CAC rises and break-even moves out | Qualify on document type and volume before offering a pilot |
| Churn above 3% a month | LTV halves | Weekly value digest; ROI dashboard; annual plans |
| Regional pricing leaves money on the table abroad | Lower ACV than the US list suggests | Review realised prices per region each quarter |
| Enterprise vendors move down-market | Price pressure at Professional and Business | Keep the per-order model and the quotation-first workflow as the difference |
| Regulatory obligations in export markets (data protection, e-invoicing rules) | Delayed entry | Legal review before each phase in Section 11 |
