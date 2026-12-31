# RevCheck — Market and Ideal Customer Profile

**Date:** 2026-12-30. **Tagline:** Protect every order. Preserve every margin. **Category:** manufacturing intelligence and profit protection.

**Evidence note.** This document is a strategy model. Statements about competitors and the category cite the [competitor comparison](competitor-comparison.md). Descriptions of how each industry handles order documents are working hypotheses drawn from the product brief and general industry practice; they are labelled as such and should be validated in discovery calls. No market-size statistic was verified in this research, so Section 7 gives a sizing method with explicit assumptions instead of a headline number.

---

## 1. The problem, in one paragraph

Manufacturers who sell engineered or made-to-order products win work with a quotation. The customer's purchase order, its revisions, emails, drawings and BOMs then arrive as a separate document set that frequently disagrees with that quotation: price, quantity, material, drawing revision, payment terms, delivery period, or extra requirements that were never priced. Today the check is manual, depends on one experienced person, and stops at order acceptance. Changes after acceptance, unpriced extras and invoice leakage are rarely reconciled back to what was approved. RevCheck automates the comparison (AI extraction plus deterministic rules and an exact-decimal financial engine), quantifies the money at stake, and tracks the order through changes, invoicing and verified ROI.

**Category validation.** Gartner published an Emerging Market Quadrant for Autonomous Sales Order Validation on 9 December 2026 ([Gartner](https://www.gartner.com/en/documents/8727789)). Enterprise buyers already budget for order automation. The underserved segment is the small and midsize manufacturer.

---

## 2. Ideal customer profile (ICP)

### Firmographics

| Attribute | Target | Why it matters |
|---|---|---|
| Size | 20–500 employees; ₹10–500 crore / $2–60 million revenue (estimate of fit, to be validated) | Large enough for order volume and margin pressure; small enough to lack a dedicated order-automation budget |
| Manufacturing mode | Make-to-order, engineer-to-order, configure-to-order, job shop, contract manufacturing | Every order starts from a quotation, so there is a baseline to compare against |
| Order volume | 20–200 customer orders a month | Below the enterprise vendors' volume packaging; above what one person can check reliably |
| Document set | 15–40 pages per order (assumption in the pricing and cost model) | PO, revisions, emails, drawings, BOMs |
| Customers | Other businesses (OEMs, tier-1 suppliers, exporters, distributors) | PO terms are imposed by the buyer and often differ from the quotation |
| Systems | Any ERP (Tally, ERPNext, Odoo, SAP B1, Dynamics 365, NetSuite, MRP tools) or spreadsheets | RevCheck sits beside the ERP and does not replace it |
| Geography | India first; then UAE, Singapore, UK, Australia, Canada, Germany, US | English-language documents first; follow-on languages later |
| Buyer | Owner/MD, commercial or sales manager, finance controller | The people who feel margin loss directly |

### Signs of a strong fit (qualify on at least three)

1. Orders arrive as PDFs, scans, emails or photos in several formats.
2. A named person (often senior) checks every PO by eye against the quotation.
3. At least one recent dispute about price, quantity, drawing revision, delivery date or terms.
4. Extra work performed on customer request without a change note or invoice.
5. Rebates, deductions or short payments that are discovered at invoicing.
6. An ERP is in place, but the quotation-to-order step happens outside it.
7. Export customers who send POs with their own terms and conditions.

### Not a fit (disqualify early)

- Make-to-stock producers whose orders are simple SKU-and-quantity lines handled by EDI.
- Companies below roughly 20 orders a month (the free evaluation may still win them later).
- Enterprises with an existing order-automation platform (Conexiom, Esker, Workist, Hypatos) unless they are dissatisfied; these are replacement deals with long cycles.
- Buyers who need the tool to create ERP sales orders on day one, before RevCheck's integrations are proven.

---

## 3. Industry segmentation

Priority is an estimate based on how often orders are engineered and how dispute-prone the document set is. The "typical document set" and "common discrepancies" columns are hypotheses to validate.

| # | Industry | Typical products and customers | Typical document set | Common discrepancies to check for | RevCheck value | Priority |
|---|---|---|---|---|---|---|
| 1 | Precision manufacturing | CNC-machined components for automotive, aerospace, medical and industrial OEMs | RFQ, quotation, PO, drawing with revision block, tolerance notes, material certificates, delivery schedule | Drawing revision mismatch, tolerance or finish not priced, material grade substitution, quantity break pricing, penalty clauses | High: every line is engineered and price leakage is per line | **Tier 1 (initial focus)** |
| 2 | Automotive components | Tier-2 and tier-3 suppliers of castings, forgings, machined parts, sub-assemblies | Supplier portals, schedules (EDI-like releases), PO, engineering change notices, PPAP records, commercial agreements | Annual price-down not reflected, volume variance against the schedule, tooling amortisation, freight terms, payment terms | High: schedules and change notices are frequent | **Tier 1 (initial focus)** |
| 3 | Industrial machinery | Machine tools, special-purpose machines, material-handling equipment | Technical offer, quotation with options, PO, acceptance criteria, milestone payment plan, scope documents | Scope options added or dropped, milestone terms changed, delivery period tied to penalties, installation and training unpriced | High: project-style orders with large amounts at stake | **Tier 1 (initial focus)** |
| 4 | Electrical components | Switchgear parts, transformers, coils, connectors, wiring harnesses, control panels | Quotation, PO, specification sheets, test requirements, standards certificates | Test and certification costs missing, copper or steel price-adjustment clauses, delivery increments, packing requirements | High: commodity-linked pricing clauses | **Tier 1 (initial focus)** |
| 5 | Electronics manufacturing | PCB assemblies, cable assemblies, box-builds for OEMs | BOM, quotation, PO, AVL (approved vendor list), build schedules, change requests | Component substitution, BOM revision drift, MOQ vs call-off quantities, NRE and tooling charges, currency clauses | Medium–high: BOM-heavy sets suit document comparison | Tier 2 |
| 6 | Metal fabrication | Sheet-metal parts, weldments, structural steel, enclosures | Drawing, quotation, PO, material specs, finishing and inspection requirements | Material thickness or grade changes, finishing and plating not quoted, tolerance class, quantity against unit price, freight | High: many small quotes and frequent revisions | **Tier 1 (initial focus)** |
| 7 | Industrial distribution | Bearings, power-transmission, electrical, MRO and automation product distributors | Quotation, PO, customer price lists, rebate agreements, freight terms | Customer-specific pricing not applied, rebates, freight and surcharges, unit of measure, delivery promises | High: this is the classic sales-order-automation segment, also served by enterprise vendors; compete on price and speed | Tier 2 |
| 8 | Textile exporters | Yarn, fabric and made-up textile exporters | Order sheets, quotation, lab-dip and quality parameters, packing lists, LC or payment terms | Quality parameter changes, packing instructions, delivery window against season, payment terms, currency and incidence clauses | High for exporters: terms changes are costly | Tier 2 |
| 9 | Packaging manufacturers | Corrugated boxes, flexible packaging, labels, injection-moulded containers | Dieline drawings, quotation, PO, artwork, material specifications, volume commitments | Artwork or dieline revision, volume commitments against price breaks, wastage allowances, delivery schedules | Medium | Tier 3 |
| 10 | Furniture manufacturing | Office, contract, institutional and custom furniture | Quotation with specifications, PO, drawings, finish and material codes, site delivery schedules | Specification substitutions, finish upgrades not priced, delivery and installation terms, quantity changes | Medium | Tier 3 |

**Sequencing recommendation:** open with the four Tier 1 industries named in the product brief plus metal fabrication. Use Tier 2 industries when a prospect is in an existing cluster (for example, a textile exporter in Coimbatore) and park Tier 3 until case studies exist.

---

## 4. Buyer personas

| Persona | Role in the deal | What they want | What they fear | Message that lands | Likely objection |
|---|---|---|---|---|---|
| **Owner / Managing Director** (common in SMEs) | Economic buyer, often the final sign-off | Margin protection; growth without adding overhead; fewer customer disputes | Losing money silently; staff resistance to new tools | "Know the financial exposure on every order before you accept it." | "We have done it this way for 20 years." |
| **Commercial / Sales Manager** | Champion and daily user | Faster order acceptance; no blame when a PO differs from the quote; clear evidence in customer conversations | Being seen as the bottleneck; losing the customer over a discrepancy | "Show the customer the exact line and clause that changed, with evidence." | "My team knows every customer's quirks." |
| **Finance Controller / CFO** | Financial buyer and renewal sponsor | Predictable margins, clean invoicing, less deduction and credit-note churn | Revenue leakage that only shows up at quarter-end | "Reconcile every invoice against approved changes and see recovered margin on one dashboard." | "Can I trust AI with numbers?" |
| **Production / Planning Head** | Influencer | Clarity on what to build and which revision; change requests that reach the shop floor | Building to an outdated drawing; unplanned work | "Every approved change is recorded and routed; nothing is built without approval." | "This is another system to update." |
| **IT / ERP Manager** | Gatekeeper | Data security, no disruption to the ERP, simple access control | Shadow IT; integration debt; uncontrolled AI usage | "Multi-tenant SaaS with role-based access, alongside your ERP, with no change to it." | "Where does our data go, and which AI provider sees it?" |

**Deal shape by persona mix (estimate):** in companies under 100 employees the owner decides and the commercial manager champions; expect one or two meetings. Above 100 employees the finance controller usually co-signs and IT reviews security; expect three to five meetings.

---

## 5. Positioning

### Positioning statement

For small and midsize manufacturers whose customer orders arrive as documents, RevCheck is a manufacturing-intelligence product that compares every purchase order and its supporting documents against the approved quotation, shows exactly where and why they differ, prices the exposure, and follows the order through changes and invoicing. Unlike ERP modules, which record what was entered, or enterprise order-automation suites sold by quote, RevCheck starts with the quotation, puts a money value on every discrepancy and can be adopted by a single manager at a published price.

### Message hierarchy

| Level | Message | Proof to build |
|---|---|---|
| Category | Manufacturing intelligence and profit protection | Category language used consistently in all material |
| Promise | Protect every order. Preserve every margin. | Tenant ROI dashboard |
| How | AI extraction, deterministic rules and an exact-decimal financial engine, with evidence on every discrepancy | Live demo on the prospect's own documents |
| Why now | Gartner recognised "autonomous sales order validation" as a category in December 2026; enterprise suites serve the top of the market ([Gartner](https://www.gartner.com/en/documents/8727789)) | Comparison against manual checking and against enterprise quotes |
| Why us | Published pricing from ₹4,999 / $99; free evaluation; no ERP project required | Pricing page; pilot results (to be collected) |

### Three competitive frames

| When the buyer says... | Frame |
|---|---|
| "Our ERP handles orders." | The ERP records what someone types in. RevCheck checks what the customer sent before it is typed in, and keeps checking through changes and invoices. |
| "We evaluated Conexiom / Esker / Workist." | Those are strong platforms for high-volume order capture into the ERP. If the quote-based price and implementation timeline fit, they may be right for you. RevCheck is built for the order volumes and budgets of small and midsize manufacturers, and starts from the quotation and its money impact. |
| "Our team checks every PO." | Keep that expertise and give it leverage: RevCheck does the line-by-line first pass with evidence, so your expert spends time on exceptions and customer conversations. |

**Claims discipline:** do not claim customers, revenue, accuracy percentages or savings until they are measured in pilots and the customer has agreed to be named.

---

## 6. Geographic prioritization

| Rank | Market | Rationale (estimate) | Entry approach |
|---|---|---|---|
| 1 | India: Tamil Nadu (Chennai, Coimbatore, Hosur), Pune, Ahmedabad, Rajkot, Bengaluru | Dense clusters of the Tier 1 industries; India list pricing; founder-led sales is practical | Direct outreach to owners and commercial managers; industry associations; ERP implementers |
| 2 | UAE, Singapore | Regional hubs for distributors and manufacturers; many India-linked owners; English-language documents; regional pricing in USD | Partners (ERP implementers, Chartered Accountants serving Indian-owned firms), remote demos |
| 3 | United Kingdom, Australia, Canada | English-language documents, established small-manufacturer bases, acceptance of SaaS | Inside sales, accounting and ERP partners |
| 4 | Germany | Large precision-manufacturing base; needs German-language documents, data-residency options and local partners | Only after data-residency and language support; channel-led |
| 5 | United States | Largest market but the most contested (Conexiom, Esker, Workist and others) | Partner-led, after reference customers in two other regions |

---

## 7. Market sizing: method and worked example (estimate)

No market-size figure was verified in this research. Use this bottom-up model and replace the assumptions with counts from official business registers or paid databases before quoting a number externally.

**Model**

1. Reachable manufacturers per region (N): companies in the target industries with 20–500 employees in the chosen clusters.
2. Fit rate (f): share of N that matches the ICP (made-to-order, 20–200 orders a month, document-based). Assumption: 40%.
3. Annual contract value (ACV): see the [commercialization strategy](commercialization-strategy.md); assumption for India mix ₹1.39 lakh (about $1,575 at an assumed ₹88 per USD).
4. Serviceable available market (SAM) = N × f × ACV.
5. Serviceable obtainable market (SOM) = SAM × share won in three years. Assumption: 0.5%.

**Worked example (illustrative numbers only)**

| Input | Assumption | Result |
|---|---|---|
| N for an Indian cluster set | 10,000 companies (hypothetical) | — |
| f | 40% | 4,000 fitting companies |
| ACV | ₹1.39 lakh | SAM ≈ ₹556 crore a year |
| Three-year share | 0.5% | ≈ 20 customers; SOM ≈ ₹2.8 crore ARR |

The lesson from the model is less the total and more the obtainable number: a few hundred paying tenants in the focus clusters is a meaningful business, and it can be reached with founder-led sales before any paid acquisition.

---

## 8. Open questions for discovery

1. How many orders per month, and what share arrive as unstructured documents?
2. Who checks the PO against the quote today, and how long does it take?
3. When did a discrepancy last cost money, and how much?
4. How are post-order changes recorded and billed?
5. Which ERP is in use, and is there an API or export?
6. Where may documents be processed (data-residency constraints)?
7. Who signs off on a tool like this, and what budget line pays for it?
