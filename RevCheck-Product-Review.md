# RevCheck product review and competitive roadmap

31 December 2026 · Review of the supplied RevCheck-Updated-with-Theme-Toggle source archive

## 1. Product decision

**Sell the verification and recovery workflow to manufacturers that already use accounting or ERP software.** Start with a machine shop, fabricator or industrial supplier that works from customer drawings, revises quotes frequently and absorbs extra work without a clean record of approval. The sales engineer, estimator, production approver and finance controller all see a different part of the same loss. The advantage worth testing is whether they can resolve it together.

In this application the manufacturer receives a customer's purchase order against its own quotation. Buying materials from several suppliers is a different process. The supplied code has customers, products, material masters and quotations. It lacks a dedicated supplier master, supplier bids and goods receipt history. A supplier ranking based on the customer table would be misleading.

**Example, using fictional amounts.** The quotation says 500 units at ₹150. The customer sends a PO for 500 at ₹135. The price gap is ₹7,500. If the customer also requests a finish costing ₹12,000, record a separate change. If the customer accepts the original price and approves the finish at ₹12,000, the invoice before tax should be ₹87,000. An avoided price reduction, approved revenue, invoiced revenue and cash collected are separate measures. Finance should prevent double counting across them.

The first demo should take a real redacted order through this chain. A prospect who struggles only with copying emails into an ERP may prefer a simpler intake product. A firm that needs production scheduling, replenishment and inventory control first should evaluate an MRP platform.

## 2. Architecture and product evidence

All file references below are relative to the extracted RevCheck directory. Backend class names are under backend/src/main/java/com/revcheck. The review combines source inspection, builds and selected runtime checks. Vendor capabilities are based on published documentation, without paid tenant access or comparative speed tests.

| Area | Evidence in the attached build | Decision and remaining risk |
|---|---|---|
| Web client | Vite, React, TypeScript, React Router, TanStack Query, Zustand, Tailwind, Lucide and Recharts. App.tsx routes into PublicShell, AuthShell and AppLayout. Shared UI and DataTable cover many modules. | Keep the stack and the existing rc.theme browser preference. The extensive light-mode overrides make one-off colors fragile. New shared colors and component rules reduce this risk. |
| Identity | AuthService, permissions, organization memberships, token refresh, MFA and server-side method authorization | Keep enforcement in Spring. Test organization switching with actual restricted roles before customer rollout. The earlier bootstrap admin issue needs a separate test because primaryMembership requires active membership. |
| Data and services | Java 21, Spring Boot, JPA, JDBC reporting, PostgreSQL and Flyway. Services cover catalog, versions, approvals, documents, recovery, reporting and subscriptions. | No migration in this update. Test each aggregate with realistic tenant sizes. Use a shared rate limiter before running multiple API replicas. |
| Input | DocumentService, DocumentTextExtractor, AiOrchestrationService, extraction jobs and corrections. Upload accepts documents and versions. | Default extraction is deterministic. An available configured provider can handle model-based work. Rasterising scanned pages alone does not yield reliable OCR. Test poor scans, units and rotated tables. |
| Matching | LineMatcher prioritizes identifiers, part numbers and descriptions, then similarity. VerificationEngine compares order terms, quantities, price, material grade and drawing revisions. | Keep deterministic arithmetic and retain original evidence. Similarity or a matching description cannot certify that engineering substitutions are interchangeable. |
| Decisions | ApprovalService, discrepancy events, configurable tolerances and ChangeRequestService move findings into decisions, cost and customer approval. | Clear queue ownership and exact filters matter more than another chart. Verify delegation, escalation and reopening under restricted accounts. |
| Finance | FinancialCalculator, InvoiceService and BenefitService support monetary impact, change linkage, reconciliation, payment and finance review. | Preserve the distinction between estimates and verified benefits. Do not use summed mixed-currency records for financial decisions. Some dashboard sums have no exchange-rate conversion or common filter scope. |
| Reporting | ReportingController and ReportService expose 18 report definitions and export paths. DashboardService aggregates organization data. | Keep all-time dashboard semantics. Add time filters only after all measures share the same cohort, time zone, date semantics and currency policy. |
| Integration | IntegrationService imports customers and products using a mapped REST source. WebhookDispatcher supports signed delivery. The publisher found in this build sends a test ping. | Connector presets alone do not provide two-way ERP posting. Confirm the customer system, sandbox access, direction, field mapping, conflict policy and error handling. |
| Commercial readiness | Pricing is volume-based. ContactSales stores a draft in the browser. Legal.tsx contains operator placeholders. | Supply company and privacy details, a real contact destination and verified service terms. Check billing, plan gates and the onboarding experience with a non-demo tenant. |

## 3. Competitive feature matrix

Read “unconfirmed” as an evidence gap. A vendor may offer an extension, partner workflow or feature outside the pages reviewed. Prices are illustrative published US monthly amounts per user unless stated otherwise. Obtain regional quotes, renewal prices, implementation, support, taxes and usage charges before comparing totals. Reference numbers link to the vendor sources at the end.

| Product and price basis | Order capture and comparison | Manufacturing and procurement | Decisions, recovery and automation | Practical trade-off for a RevCheck buyer |
|---|---|---|---|---|
| RevCheck supplied build · ₹4,999 / ₹12,999 / ₹29,999 per month for 100 / 500 / 2,000 orders | File extraction, deterministic matching, tolerances, evidence and duplicate checks | Product BOM, materials, customer quote versions and PO costs. Supplier bidding and capacity planning absent | Approval routing, costed changes, unbilled work, invoice reconciliation and finance verification | Most relevant when revisions erode margin. Deployment, rule setup and integration reliability are still buyer risks. |
| MRPeasy Starter · $49 [1] | Order entry within a manufacturing suite. Customer PO versus approved quote evidence unconfirmed | Planning, inventory, warehouse and workforce workflows | Production reporting and purchasing in one system | Strong operational starting point for small factories. RevCheck can complement it at order acceptance. |
| MRPeasy Professional · $69 [1] | Customer portal and configured products | Quality control, subcontracting, serial numbers and configurable BOMs | Traceability and richer production options | Prefer it when shop-floor traceability is the gap. Demonstrate revision pricing alongside that data. |
| MRPeasy Enterprise · $99 [1] | Revision and version controls | Multiple sites, stock locations, barcode workflows and advanced scheduling | Formal approvals and production controls | Avoid claims of exclusive revision control. Show the link from a changed specification to a separately billed charge. |
| MRPeasy Unlimited · $149, minimum two seats [1] | Broader integration options | Enterprise functions with higher limits | Standard API and webhook support for paid accounts on this tier. Pro API has additional seat conditions | A possible integration partner. Verify customer tier before quoting an integration. |
| Odoo Standard · $24.90 [2–4] | Sales, quotations, purchases and supplier RFQ comparisons | Broad inventory, production and accounting coverage | Connected application workflows. Custom external API access is restricted by plan | Effective when teams want one suite. Customer-specific discrepancy handling may require configuration. |
| Odoo Custom · $49 [2–4] | Standard capabilities plus Studio and external API | Multi-company options and custom deployments | A partner can build custom verification and approval logic | A credible build-versus-buy alternative. Benchmark time to deploy and ongoing rule maintenance. |
| ERPNext · GPLv3 licence [5,6] | Quotations, sales orders and purchasing documents | Stock, manufacturing, procurement, finance and project workflows | Approval workflows and extensibility | Flexible with an implementation team. The open licence does not include migration, hosting or support. |
| Frappe Cloud Classic · from ₹820/month [7] | Depends on installed apps | Depends on installed apps | Managed site infrastructure | Hosting cost only. Budget separately for implementation and application configuration. |
| New Frappe Cloud · managed Starter shown at $25/month [8] | Same distinction as Classic | Depends on deployed software | Managed hosting bundles and separate VM pricing | ₹2,500 was supplied in the brief. The retrieved page showed USD, so the exact INR amount remains unverified. |
| Conexiom · quote needed [9] | Document capture, validation and correction against customer rules | ERP-connected order entry and invoice automation | High-throughput handling with exceptions | Benchmark touchless processing, onboarding and error rates. RevCheck should compete on technical revisions and recovery evidence. |
| WFX ERP · quote needed [10] | Apparel-specific order and document work | Sampling, costing, procurement, production and budgets | Cross-functional approvals and factory workflows | Strong fit for apparel. Start RevCheck with engineering suppliers where drawing and material changes drive cost. |
| 9catalyst PO Checker · plans from $149/month plus $300 setup per agent [11,12] | Matches customer PO and quote lines, checking parts, terms, quantity and price | Focused distributor workflow with other available agents | Credit-based automation. Entry plan lists 500 credits. Credits and orders are different units | Closest direct overlap. Win by demonstrating what happens after an exception, through costing, authorization, invoice and payment. |

**Price context.** Five initial MRPeasy Starter seats at $49 cost $245/month. Five Odoo Standard seats at $24.90 are $124.50/month on the cited terms. RevCheck Professional lists $249/month for 500 orders, about $0.50 per order at full usage or $2.49 at 100 orders. These are different scopes and billing units. Compare total cost per correctly reviewed order, including people, model calls and implementation. The supplied RevCheck Starter price is $99 and Professional includes the advertised recovery workflow. Consider a guided trial of recovery with one real case before asking customers to upgrade.

## 4. What could win and how to prove it

The strongest demonstrated combination is structured commercial and technical comparison, revision history, approval and invoice follow-through. The direct competitor already compares PO and quote lines. No evidence establishes superior accuracy, reliability, savings or usability across the market.

| Capability requested | Current position | Priority and proposed acceptance test |
|---|---|---|
| AI verification, OCR and AI summaries | Optional provider extraction, heuristic fallback and source review. A read-only assistant exists. | P1. Use annotated original documents. Require citations per changed field, explicit unknown values and no model-generated financial calculations. Start with an evidence-based deterministic summary. |
| Price, part, quantity, description and specification exceptions | Existing matching and business rules cover much of this | P0. Add a benchmark for split shipments, merged lines, substitute materials, unit conversions, rounding and duplicate identifiers. Review ambiguous matches manually. |
| Duplicate PO and document handling | Document duplicates and order-number/revision conflicts are checked | P0. Test simultaneous intake, reordered files and two customers using the same number. Add durable intake request IDs before unattended retries. |
| Bulk processing | This update adds sequential uploads, per-file status and explicit retry | P1. Add durable inbox batches, resumable work and email-to-order grouping after validating volume. Never silently combine unrelated orders. |
| Alerts, approvals and exceptions | Role-based decisions, notifications, escalations, business rules and event history | P1. Add an owner and due time per exception, supported delivery events, reminders, deduplication and an escalation outcome. Measure overdue queue age. |
| Savings, impact and reporting | Exposure calculation, billed work, verified benefits and exports | P0. Use one ledger per currency or locked exchange rates with dates. Reconcile partial invoices, credits and refunds. Require evidence before counting savings. |
| ERP and API | REST import for master data and webhook tests | P1. Choose the first ERP based on paid pilots. Make read-only quote import and cross-reference reliable before enabling approved write-back. |
| Multi-company, branches, roles and audit | Organization memberships and access checks exist. Branch-level separation unconfirmed | P0 for access tests, P2 for branches. Test negative cases across tenant IDs, file downloads, reports, exports and background jobs. Add branch scopes only with a real branch use case. |
| Supplier quotation analysis, performance and procurement analytics | No dependable supplier, goods-receipt or inspection history in this application | P2 or partner integration. Import RFQs and bids, normalize currency, freight, MOQ and lead time, then compare quoted lead times to accepted receipts and defects. |
| Anomalies and forecasting | Rules work without training data | P2. After gathering labeled decisions, flag unusual price or term changes relative to that customer and SKU. Show the baseline, sample size and reason. Never auto-approve based on anomaly scores. |

## 5. Workflow and UX changes delivered

1. **Discover.** Marketing now uses the supplied dark visual direction, an interactive nine-step fictional order and moving document symbols. The visual example distinguishes a price gap from a separately approved change.
2. **Sign in.** The two stepped grids float at their edges and react locally to hover. Focus remains on the credentials and MFA controls. Reduced-motion users receive static decoration.
3. **Decide.** Four headline metrics lead into the review queue, with critical orders first. Two charts give context. More analysis contains detailed charts, workload, activity, deliveries, quick links and the explanatory legend. The queue represents overlapping categories, not unique orders.
4. **Navigate.** Fold individual navigation groups, collapse the rail or use search on smaller screens. The current group opens on section changes. Shared surface, input, table, tab, badge and chart rules cover existing modules while preserving the stored light option.
5. **Intake.** Select up to 20 files for one customer. Mixed document types use automatic classification. Each request uses the existing upload endpoint. A failure remains visible and retry skips successful rows. A transport failure can occur after a server commit, so check the list first. The queue is in memory and does not resume after navigation.
6. **Investigate.** Field and department filters previously examined the most recent 100 matching findings. The API now filters within the current organization before counting and paging. The field selector retrieves distinct organization fields. Page subtotals remain explicitly scoped to visible records.
7. **Approve.** The old team lookup called a nonexistent organization URL. Approval Centre now uses the existing authorized users endpoint. Only active colleagues are offered, with a message for users without team access. Long names and task actions wrap on mobile.
8. **Commercial honesty.** The pricing page uses the same 15% annual discount formula as the backend. Copy now describes webhook test delivery and distinguishes integration work from finished connectors. No billing or authorization policy changed.

## 6. Pilot and release plan

| Timing | Owner and work | Exit criterion |
|---|---|---|
| Before live data | Engineering and operations. Review tenant access, storage backup and restore, demo flags, queue limits, admin sign-in, legal placeholders and contact delivery. | Restore a staging snapshot. Confirm cross-tenant denial, one successful restricted-role workflow and no demo users in the live environment. |
| Weeks 1–2 | Sales engineering and finance. Collect 100 redacted PO/quote pairs across at least three real layouts, including revisions, bad scans and partial orders. Label each with two reviewers. | Agree the comparison baseline and each severity. No known unresolved critical miss in the agreed test set. Record every false positive. |
| Weeks 3–5 | Product and finance. Add a downloadable evidence packet for each change, with original source, corrected value, approval timestamps, invoice line and payment allocation. | A controller can reconcile every reported recovery to its records and export a customer-ready history. |
| Weeks 6–9 | Integration engineering. Build one monitored read-only ERP connector plus a durable intake queue. | Rerunning the same batch cannot create extra orders. Every rejected row includes a reason and a recovery path. |
| Weeks 10–12 | Product owner. Run paid pilots alongside the customer's normal process. | Compare median minutes per order, critical recall, false alerts, approval aging, verified collections and support effort. Continue only where the customer can substantiate value. |

**Pilot scorecard.** Critical recall equals correctly flagged critical issues divided by all independently identified critical issues. False alert share equals rejected alerts divided by reviewed alerts. Track review effort with the same document set and users, including time correcting extracted fields. Calculate net value from finance-confirmed incremental contribution plus separately documented avoided cost, less operating cost. Keep cash collected, gross incremental billing and protected profit separate. Report unknown and disputed items.

## Vendor sources

Commercial terms can change. Odoo rates are the US examples in its published comparison. The introductory annual-billing context comes from the supplied brief. Renewal prices were not confirmed. Conexiom and WFX custom pricing is taken from the brief, with no independent contract quote.

1. [MRPeasy plans and features](https://www.mrpeasy.com/pricing/)
2. [Odoo published US pricing comparison](https://www.odoo.com/blog/business-hacks-1/quickbooks-alternative-2323)
3. [Odoo alternative RFQs](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase/manage_deals/calls_for_tenders.html)
4. [Odoo external API access](https://www.odoo.com/documentation/19.0/developer/reference/external_rpc_api.html)
5. [ERPNext feature overview](https://frappe.io/erpnext)
6. [ERPNext licensing](https://docs.frappe.io/erpnext/open-source)
7. [Classic hosting plans](https://frappe.io/cloud/pricing)
8. [New Frappe Cloud managed hosting and infrastructure](https://frappe.io/cloud/new/pricing)
9. [Conexiom capture and automation](https://conexiom.com/)
10. [WFX apparel manufacturing](https://www.worldfashionexchange.com/apparel-erp-software/)
11. [9catalyst PO Checker](https://9catalyst.com/agent/po-checker)
12. [9catalyst plans and setup fees](https://9catalyst.com/pricing)
