# RevCheck — Operating Costs (Monthly) and One-off Setup Costs

**Date:** 2026-12-30. **Status:** planning model. Every figure is an **estimate** built on the assumptions stated here. Items marked **Verified** are unit prices read from the cited page on 2026-12-30; volumes, staffing and salaries are RevCheck assumptions.

**Conventions:** ₹88 = US$1 (assumption, not verified). Salaries are loaded monthly costs for an India-based team (salary, benefits, equipment and employer contributions). "Tenant" means a paying tenant unless stated.

---

## 1. Scale assumptions

| Input | 10 tenants | 100 tenants | 1,000 tenants |
|---|---|---|---|
| Paying tenants | 10 | 100 | 1,000 |
| Plan mix | 50% Starter, 35% Professional, 15% Business (same at every scale) | Same | Same |
| Orders per paying tenant per month | 525 (mix-weighted) | 525 | 525 |
| Orders from paying tenants per month | 5,250 | 52,500 | 525,000 |
| New free evaluations per month (15 orders used each) | 10 | 25 | 150 |
| Document set size | 25 pages on average (product brief: 15–40 pages) | Same | Same |
| AI routing | 80% small model, 20% mid model (about $0.017 per order) | Same | Same |
| New paying tenants per month | 5 | 8 | 25 (replacing churn) |
| Share of export-market tenants | 0% | 10% | 30% |

---

## 2. Unit prices (Verified 2026-12-30)

| Item | Unit price | Source |
|---|---|---|
| Virtual server: 2 GB $12; 4 GB $24; 8 GB $44 | Per month | [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/) |
| Managed PostgreSQL, high availability: 2 GB $60; 8 GB $230; 16 GB $245 (standard plan) to $490 (high availability); 32 GB $980 | Per month | Same |
| Object storage | $0.0185 per GB-month; $4.50 per million class A operations; $0.36 per million class B operations; egress free | [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) |
| Transactional email | $0.16 per 1,000 emails (Essentials plan, first volume tier) | [Amazon SES pricing](https://aws.amazon.com/ses/pricing/) |
| Monitoring | Free tier $0 (10k active series, 14-day retention); Advanced $19 per month plus usage ($6.50 per 1k series) | [Grafana Cloud pricing](https://www.grafana.com/pricing/) |
| AI tokens (US$ per 1M, input / output) | gpt-6-luna $0.10 / $0.50; gpt-6.1-terra $1.00 / $5.00; gpt-6.2-sol $2.00 / $10.00 | [OpenAI API pricing](https://platform.openai.com/docs/pricing) |

Amazon S3 and Amazon RDS list prices could not be read from their pages in this research, so Lightsail and R2 stand in as the priced reference. Enterprise-grade deployments would normally use RDS; budget a higher database line before signing an Enterprise customer.

---

## 3. Monthly operating cost by scale (estimate)

| Line item | 10 tenants | 100 tenants | 1,000 tenants | Basis |
|---|---|---|---|---|
| Application servers | ₹2,100 | ₹6,300 | ₹31,000 | 2 × $12; 3 × $24; 8 × $44 |
| PostgreSQL (high availability) | ₹5,300 | ₹20,200 | ₹1,29,400 | 2 GB $60; 8 GB $230; 32 GB $980 plus $490 read replica |
| Object storage | ₹100 | ₹2,100 | ₹12,000 | 2, 3 and 4 GB per tenant plus operations |
| Email | ₹70 | ₹2,100 | ₹28,200 | 500, 1,500 and 2,000 emails per tenant at $0.16 per 1,000 |
| Monitoring and logging | ₹0 | ₹4,800 | ₹22,000 | Free tier; Advanced plus usage; larger usage |
| Backups and restore tests | ₹440 | ₹2,600 | ₹26,400 | Assumed $5, $30, $300 |
| Network, TLS, secrets, WAF | ₹90 | ₹1,800 | ₹8,800 | Assumed $1, $20, $100 |
| **Infrastructure subtotal** | **₹8,100** | **₹40,000** | **₹2,57,800** | About $92, $455 and $2,930 |
| AI processing | ₹8,100 | ₹79,000 | ₹7,88,000 | 5,400, 52,900 and 527,000 orders at about $0.017 |
| Support and onboarding staff | ₹15,000 | ₹93,000 | ₹10,93,000 | See Section 4 |
| Engineering and DevOps | ₹3,00,000 | ₹4,50,000 | ₹10,50,000 | 2, 3 and 7 FTE at ₹1.5 lakh |
| Software tooling | ₹15,000 | ₹45,000 | ₹1,60,000 | See Section 5 |
| Security and compliance | ₹0 | ₹10,000 | ₹1,50,000 | SOC 2 readiness, vulnerability scanning, audit support |
| Administration, legal, insurance | ₹30,000 | ₹60,000 | ₹2,50,000 | Accounting, audit, legal retainer, insurance |
| Marketing | ₹10,000 | ₹1,00,000 | ₹8,00,000 | Founder-led; light paid; ongoing programmes |
| **Total operating cost** | **₹3,86,000** | **₹8,77,000** | **₹42,49,000** | — |
| Sales cost (growth-dependent) | ₹1,75,000 | ₹5,20,000 | ₹16,25,000 | New tenants × CAC of ₹35,000, ₹65,000 and ₹65,000 |
| **Total including sales** | **₹5,61,000** | **₹13,97,000** | **₹58,74,000** | — |
| Revenue (India ARPA ₹11,549; export tenants at US$ pricing) | ₹1,15,000 | ₹12,39,000 | ₹1,40,64,000 | Export tenants: 0, 10 and 300 |
| Operating result before sales cost | −₹2,71,000 | +₹3,62,000 | +₹98,15,000 | — |

AI sensitivity: if half of all orders need the mid model instead of 20%, the AI line roughly doubles (to about ₹16,000, ₹1.56 lakh and ₹15.6 lakh). Drawings and scans may cost more than the 1,000-tokens-per-page assumption; measure in pilots.

---

## 4. Support and onboarding staff (estimate)

| Input | 10 tenants | 100 tenants | 1,000 tenants |
|---|---|---|---|
| Support hours per paying tenant per month (including free users) | 1.8 | 1.8 | 1.8 |
| Support hours per month | 18 | 180 | 1,800 |
| Onboarding hours per new tenant | 4 | 4 | 4 |
| Onboarding hours per month | 20 | 32 | 100 |
| Total hours per month | 38 | 212 | 1,900 |
| Full-time equivalents (160 hours) | 0.25 | 1.3 | 11.9 |
| Team lead | — | — | 1 |
| Evening coverage for export customers | — | — | 2 |
| Loaded cost per FTE per month | ₹70,000 (support); ₹1,20,000 (lead) | Same | Same |
| **Monthly cost** | **₹15,000** | **₹93,000** | **₹10,93,000** |

At 10 tenants the founders handle most support; the figure covers a part-time assistant.

---

## 5. Software tooling (estimate)

| Category | Examples | 10 tenants | 100 tenants | 1,000 tenants |
|---|---|---|---|---|
| Customer relationship management and outreach | CRM, email sequencing, LinkedIn tools | ₹0 (free tiers) | ₹15,000 | ₹80,000 |
| Billing, invoicing and tax | Subscription billing, GST invoicing | ₹3,000 | ₹10,000 | ₹40,000 |
| Support desk and WhatsApp Business API | Shared inbox, help centre, WhatsApp conversations | ₹2,000 | ₹8,000 | ₹20,000 |
| Developer and operations tools | Source hosting, continuous integration, error tracking, secrets, uptime page | ₹7,000 | ₹7,000 | ₹15,000 |
| Productivity and documents | Email, documents, meetings, e-signature | ₹3,000 | ₹5,000 | ₹5,000 |
| **Total** | | **₹15,000** | **₹45,000** | **₹1,60,000** |

---

## 6. Cost to serve (estimate)

| Measure | 10 tenants | 100 tenants | 1,000 tenants |
|---|---|---|---|
| Direct cost per paying tenant per month (infrastructure, AI, support) | ₹3,100 | ₹2,120 | ₹2,140 |
| As a share of revenue at India ARPA | 27% | 18% | 19% |
| As a share of revenue at US ARPA (₹19,932) | 16% | 11% | 11% |
| All-in cost per tenant (total operating cost ÷ tenants) | ₹38,600 | ₹8,770 | ₹4,250 |

Direct costs are roughly flat per tenant; the fall in all-in cost comes from spreading fixed staff, tooling and administration across more tenants. The 10-tenant column is therefore dominated by the team needed to build and run the product, not by serving customers.

---

## 7. One-off company setup costs (estimate)

These are planning ranges for an India-based private limited company. They were **not** checked against supplier quotations in this research.

| Item | Estimate (₹) | Notes |
|---|---|---|
| Company incorporation (government fees, digital signatures, director numbers, stamp duty, professional fees) | 15,000–30,000 | Private limited company with two directors |
| GST registration | 2,000–5,000 | Professional fee; needed to bill Indian customers |
| Udyam (MSME) registration, professional tax, shop and establishment | 2,000–5,000 | State-dependent |
| Trademark application | 9,000–15,000 | Two classes, including attorney fees |
| Bank account and payment gateway set-up | 0–10,000 | Gateway activation fees vary |
| Legal documents: subscription terms, privacy policy, data-processing terms, employment contracts | 50,000–1,50,000 | Needed before the first export customer |
| Brand, website and pricing page | 50,000–1,00,000 | Design and build |
| Laptops and development equipment (three people) | 4,50,000 | ₹1.5 lakh each |
| Accounting and payroll set-up | 10,000 | — |
| Security baseline review (external) | 1,00,000–3,00,000 | Can be deferred until after the first export customers |
| **Total** | **About ₹6.9 lakh to ₹9.8 lakh** | — |

Later market entry (UAE, Singapore) adds company or free-zone set-up, local accounting and visa costs. These were not researched and should be quoted by a local adviser before committing to the sequence in the [commercialization strategy](commercialization-strategy.md).

---

## 8. What to measure to replace these estimates

1. AI tokens and cost per order by document type (text PDF, scan, drawing, spreadsheet).
2. Emails and storage per tenant per month.
3. Support hours per tenant per plan.
4. Conversion from free evaluation to paid, to size the free-tier cost.
5. Engineering and DevOps time spent on running the service versus building features.
