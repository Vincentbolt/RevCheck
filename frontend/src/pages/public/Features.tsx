import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Bot, ClipboardCheck, FileCheck, FileSearch, GitPullRequestArrow, ListChecks, Receipt, ShieldCheck, Wallet, Webhook,
  Check, Clock, type LucideIcon,
} from 'lucide-react';
import { Reveal } from '../../components/motion';

interface Section { id: string; icon: LucideIcon; title: string; lead: string; points: string[]; panel: 'extract' | 'rules' | 'money' | 'flow' | 'unbilled' | 'approval' | 'invoice' | 'copilot' | 'api' | 'audit' }

const SECTIONS: Section[] = [
  { id: 'document-intelligence', icon: FileSearch, title: 'Document intelligence',
    lead: 'Quotations, purchase orders and their revisions, emails, drawings, BOMs and invoices are read as one document set, not as separate files.',
    points: [
      'Twelve document categories: RFQ, quotation, purchase order, revised purchase order, engineering drawing, BOM, commercial agreement, customer amendment, delivery instruction, invoice, credit note and inspection requirement.',
      'PDF with a text layer or scanned page images, Excel, CSV, DOCX, TXT and EML, PNG and JPEG; up to 25 MB per file by default.',
      'Every extracted value keeps its source document, page and a confidence score.',
      'Low-confidence or ambiguous line matches are flagged for a person to confirm instead of being guessed.',
      'Your choice of AI provider — OpenAI, Azure OpenAI, Anthropic, Gemini or a local OpenAI-compatible endpoint — or a deterministic extraction mode that uses no external AI.',
    ], panel: 'extract' },
  { id: 'verification-engine', icon: ListChecks, title: 'Verification engine',
    lead: 'Deterministic, editable rules compare what the customer sent against the approved quotation. The same documents and the same rules always produce the same findings.',
    points: [
      'Twenty default rules across commercial, technical, operational and financial checks: price variance, quantity mismatch, missing or unquoted lines, discounts, minimum order quantity, quotation validity, currency, payment terms, freight, incoterms, material grade, drawing revision, finish, tolerances, delivery period and location, packaging, unit of measure, part-number mapping and margin below target.',
      'Each finding shows the expected value, the received value, the evidence and a severity.',
      'Rules carry a tolerance, an approver role and a department, so a finding reaches the right person.',
      'Tolerances are editable, and industry templates adjust them — a tighter price tolerance for distribution, for example.',
    ], panel: 'rules' },
  { id: 'financial-engine', icon: Wallet, title: 'Financial engine',
    lead: 'Every discrepancy gets a money value. The calculation is performed by code in exact decimal arithmetic; the AI never computes money.',
    points: [
      'Financial exposure: the profit difference between the quoted order and what was actually received.',
      'Margin deterioration: quoted margin against current margin, in percentage points.',
      'Recoverable charges: additional work the customer asked for that has not yet been approved or billed.',
      'Amounts are stored as fixed-scale decimals (numeric(18,2)) — no floating point and no model output.',
      'A margin-below-target rule flags any order that falls under the margin target you set.',
    ], panel: 'money' },
  { id: 'change-management', icon: GitPullRequestArrow, title: 'Change management',
    lead: 'A customer change after order acceptance becomes a costed, approved and tracked request, not a note in someone\'s inbox.',
    points: [
      'Detected from a revised purchase order, a customer email or a manual request, and linked to the order and the lines it affects.',
      'Costing: itemise the additional work and the charge you propose.',
      'Internal approval by role, then the customer\'s decision, recorded together with the evidence.',
      'Implemented and invoiced, or commercially waived with a reason — every outcome stays on the record.',
      'Change management is not part of the Free evaluation; it starts with the Starter plan.',
    ], panel: 'flow' },
  { id: 'unbilled-work', icon: Receipt, title: 'Unbilled work detection',
    lead: 'Approved work that never reached an invoice is found before the invoice is issued, not at quarter-end.',
    points: [
      'Approved change requests are matched against the order\'s invoice lines.',
      'Approved work missing from the invoice is flagged as missing; invoice lines without an approved basis are flagged as unexpected.',
      'Recoverable amounts are listed per order with their status until they are invoiced and paid.',
      'Invoice reconciliation and revenue recovery start with the Professional plan.',
    ], panel: 'unbilled' },
  { id: 'approvals', icon: ClipboardCheck, title: 'Approvals with SLA and escalation',
    lead: 'Approvals route to a role with a time limit, and escalate when the limit passes. People decide; RevCheck keeps the clock.',
    points: [
      'Policies trigger on attributes such as order risk level, margin below target, price variance, material or drawing changes, delivery reduction and additional cost above a threshold.',
      'Each step names an approver role and a service level in hours.',
      'Overdue tasks escalate to the organisation owners.',
      'RevCheck never approves on anyone\'s behalf; every decision records who made it and when.',
    ], panel: 'approval' },
  { id: 'invoice-reconciliation', icon: FileCheck, title: 'Invoice reconciliation',
    lead: 'Invoices are reconciled against the order and its approved changes, and payments are tracked to closure.',
    points: [
      'Invoices are created from the order; each line is matched to an order line or an approved change item.',
      'Match states: matched, mismatch, missing from the invoice, unexpected on the invoice.',
      'Payments are recorded against the invoice with balances, partial payments and overdue status.',
      'Recovered revenue feeds the ROI dashboard only after a finance user verifies it.',
    ], panel: 'invoice' },
  { id: 'copilot', icon: Bot, title: 'RevCheck Copilot',
    lead: 'Ask a question in plain language. The answer is computed from your own records and cites them.',
    points: [
      'Questions are routed by intent to approved calculation services and organisation-scoped queries.',
      'The AI model only drafts the explanatory text; the numbers come from the same deterministic services as the dashboards.',
      'Answers carry the record ids they were computed from. When nothing can answer the question, Copilot says so.',
      'It never invents records and never acts: it does not approve, send or modify anything.',
      'Copilot is included from the Business plan.',
    ], panel: 'copilot' },
  { id: 'integrations', icon: Webhook, title: 'Integrations',
    lead: 'RevCheck sits beside your ERP. It does not replace it, and it does not need an ERP project to start.',
    points: [
      'REST API and opt-in signed webhooks for approved changes and missing charges on approved HTTPS hosts.',
      'REST import with field mapping, plus CSV and Excel import.',
      'Connector presets for Odoo, ERPNext, Tally, Zoho, MRPeasy, SAP, NetSuite, Dynamics 365, Outlook and Gmail.',
      'Plainly stated: the presets are provided in the product and have not been certified against every live system. Confirm yours during a pilot.',
      'Webhooks and the REST API start with the Professional plan; ERP integrations are an Enterprise feature.',
    ], panel: 'api' },
  { id: 'security', icon: ShieldCheck, title: 'Security and isolation',
    lead: 'Engineering you can audit: isolation in the data layer, short-lived sessions, multi-factor authentication and an append-only trail.',
    points: [
      'Tenant isolation: every record carries an organisation id, and lookups by id are restricted to the current organisation in the repository layer. A crafted identifier from another organisation resolves to not found.',
      'JWT authentication with short-lived access tokens, passwords hashed with BCrypt, and per-IP rate limiting on authentication endpoints.',
      'Optional multi-factor authentication with RFC 6238 time-based one-time codes.',
      'Append-only audit log with actor, action, entity, before and after values and IP address.',
      'You decide where document content goes: a hosted AI provider, a local OpenAI-compatible endpoint, or the deterministic mode that sends nothing externally.',
    ], panel: 'audit' },
];

const MockHead = ({ title, tag }: { title: string; tag: string }) => (
  <div className="lp-mock-head"><b>{title}</b><span className="lp-badge">{tag}</span></div>
);

function Panel({ kind }: { kind: Section['panel'] }) {
  switch (kind) {
    case 'extract':
      return (
        <div className="lp-mock">
          <MockHead title="Extraction · PO-ASH-2026107 (R1)" tag="Illustrative example" />
          <table className="lp-table"><thead><tr><th>Field</th><th>Value</th><th>Source</th><th>Confidence</th></tr></thead>
            <tbody>
              {[['Unit price · line 1', '₹135.00', 'PO R1 · p.1', '96%'], ['Payment terms', '90 days', 'PO · p.1', '93%'], ['Delivery period', '30 days', 'PO · p.1', '91%'],
                ['Drawing revision', 'V2', 'DRG-0103 · title block', '84% · confirm'], ['Packaging', 'Export-grade, VCI bags', 'Customer email · 18 Jan', '88%']].map((r) => (
                  <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>))}
            </tbody></table>
        </div>
      );
    case 'rules':
      return (
        <div className="lp-mock">
          <MockHead title="Findings · 5 open" tag="Deterministic rules" />
          <div className="lp-code" style={{ marginTop: 0 }}>
            {['CRITICAL · unit price 150.00 → 135.00', 'HIGH · delivery 45 → 30 days', 'HIGH · payment 30 → 90 days', 'MEDIUM · packaging Standard → Export-grade seaworthy', 'INFORMATION · customer part number not mapped'].map((l) => <p key={l}>{'=>'} {l}</p>)}
          </div>
        </div>
      );
    case 'money':
      return (
        <div className="lp-mock">
          <MockHead title="Financial impact · calculated" tag="Illustrative example" />
          <div className="lp-kv">
            <div><span>Revenue quoted → received</span><b>₹15,00,000 <span className="lp-arrow">→</span> ₹13,50,000</b></div>
            <div><span>Gross profit</span><b className="bad">₹4,00,000 <span className="lp-arrow">→</span> ₹1,50,000</b></div>
            <div><span>Exposure</span><b className="bad">₹2,50,000</b></div>
            <div><span>Margin</span><b>26.67% <span className="lp-arrow">→</span> 11.11%</b></div>
            <div><span>Deterioration</span><b className="bad">15.56 pts</b></div>
            <div><span>Method</span><b style={{ fontSize: 14 }}>Exact decimal arithmetic · not AI</b></div>
          </div>
        </div>
      );
    case 'flow':
      return (
        <div className="lp-mock">
          <MockHead title="Change request CR-2026-000031" tag="Illustrative example" />
          <div className="lp-chips" style={{ marginTop: 0 }}>
            {['DETECTED', 'COSTING_REQUIRED', 'PENDING_INTERNAL_APPROVAL', 'CUSTOMER_APPROVAL_PENDING', 'IMPLEMENTED', 'INVOICED'].map((s, i, a) => (
              <span key={s} style={i === 4 ? { borderColor: 'var(--acc)', color: 'var(--acc)' } : undefined}>{s}{i < a.length - 1 ? ' ›' : ''}</span>))}
          </div>
          <table className="lp-table" style={{ marginTop: 16 }}><thead><tr><th>Item</th><th>Qty</th><th>Charge</th></tr></thead>
            <tbody>{[['Zinc-nickel coating on all units', '1', '₹32,000'], ['Export packaging with VCI bags', '1', '₹18,000'], ['Third-party inspection certificate', '1', '₹22,000'], ['EN 10204 3.1 material certificates', '1', '₹13,000']].map((r) => (
              <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>))}
              <tr><td><b>Proposed charge</b></td><td /><td><b>₹85,000</b></td></tr>
            </tbody></table>
        </div>
      );
    case 'unbilled':
      return (
        <div className="lp-mock">
          <MockHead title="Unbilled work · INV-2026-000038 draft" tag="Illustrative example" />
          {[['Zinc-nickel coating', '₹32,000'], ['Export packaging with VCI bags', '₹18,000'], ['Third-party inspection certificate', '₹22,000'], ['EN 10204 3.1 certificates', '₹13,000']].map(([t, v]) => (
            <div key={t} className="lp-doc"><Receipt size={16} /><div><p>{t}</p><small>Approved in CR-2026-000031 · MISSING_FROM_INVOICE</small></div><b style={{ fontSize: 14, fontWeight: 500 }}>{v}</b></div>))}
          <p style={{ marginTop: 14, fontSize: 14 }}>Recoverable on this invoice <b style={{ fontWeight: 600 }}>₹85,000</b></p>
        </div>
      );
    case 'approval':
      return (
        <div className="lp-mock">
          <MockHead title="Approval policy · High-risk orders" tag="Illustrative example" />
          <p className="lp-help" style={{ marginTop: 0 }}>Trigger: order risk level in CRITICAL, HIGH</p>
          <div className="lp-doc" style={{ marginTop: 12 }}><Check size={16} /><div><p>Sales manager · SLA 48 h</p><small>Decided · approved</small></div></div>
          <div className="lp-doc"><Clock size={16} /><div><p>Finance manager · SLA 24 h</p><small>Pending · escalates to owners when overdue</small></div></div>
        </div>
      );
    case 'invoice':
      return (
        <div className="lp-mock">
          <MockHead title="Reconciliation · INV-2026-000038" tag="Illustrative example" />
          <table className="lp-table"><thead><tr><th>Line</th><th>Amount</th><th>Match</th></tr></thead>
            <tbody>
              {[['Precision flange DN50 SS304 · 10,000 PCS', '₹13,50,000', 'MATCHED'], ['CR-2026-000031 · approved additional work', '₹85,000', 'MISSING_FROM_INVOICE'], ['Freight · not on order or quotation', '₹6,000', 'UNEXPECTED_ON_INVOICE']].map((r) => (
                <tr key={r[0]}>{r.map((c, i) => <td key={i}>{i === 2 ? <span className="lp-badge">{c}</span> : c}</td>)}</tr>))}
            </tbody></table>
        </div>
      );
    case 'copilot':
      return (
        <div className="lp-mock">
          <MockHead title="Copilot" tag="Illustrative example" />
          <p style={{ fontSize: 14 }}><b style={{ fontWeight: 500 }}>Which open orders are below our 15% margin target?</b></p>
          <p style={{ fontSize: 14, marginTop: 12 }}>Two open orders are below the 15% target, with combined exposure of <b style={{ fontWeight: 600 }}>₹4,10,000</b>. Computed from the profitability snapshot of each order.</p>
          <div className="lp-chips"><span>Cites PO-ASH-2026107</span><span>Cites PO-ASH-2026142</span><span>Numbers from the financial engine</span></div>
        </div>
      );
    case 'api':
      return (
        <div className="lp-mock">
          <MockHead title="Webhook endpoint · order.verified" tag="Integration" />
          <div className="lp-code" style={{ marginTop: 0 }}>
            {['POST https://erp.example/hooks · X-RevCheck-Event: order.verified', 'X-RevCheck-Signature: sha256=…', 'delivery 7c1e… · SUCCEEDED · HTTP 200 · attempt 1', 'delivery 9a02… · PENDING · retry with exponential back-off'].map((l) => <p key={l}>{'=>'} {l}</p>)}
          </div>
          <div className="lp-chips">{['Odoo', 'ERPNext', 'Tally', 'Zoho', 'MRPeasy', 'SAP', 'NetSuite', 'Dynamics 365', 'Outlook', 'Gmail'].map((n) => <span key={n}>{n} preset</span>)}</div>
        </div>
      );
    case 'audit':
      return (
        <div className="lp-mock">
          <MockHead title="Audit log" tag="Illustrative example" />
          <div className="lp-code" style={{ marginTop: 0 }}>
            {['ORDER_VERIFIED · PurchaseOrder PO-ASH-2026107 · arun@ashoka.example', 'PENDING_INTERNAL_APPROVAL · ChangeRequest CR-2026-000031 · before → after values stored', 'ORDER_APPROVED · PurchaseOrder PO-ASH-2026107 · owner@ashoka.example', 'PAYMENT_RECORDED · Invoice INV-2026-000038 · finance@ashoka.example'].map((l) => <p key={l}>{'=>'} {l}</p>)}
          </div>
          <div className="lp-chips">{['Tenant-scoped repositories', 'JWT · short-lived access tokens', 'BCrypt passwords', 'TOTP multi-factor', 'Rate limiting', 'Provider choice or deterministic mode'].map((n) => <span key={n}>{n}</span>)}</div>
        </div>
      );
  }
}

export default function Features() {
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => { document.title = 'Features — RevCheck'; }, []);
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 56 }}>
        <Reveal>
          <p className="lp-kicker">Product</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>From the customer's document to the money, with evidence at every step</h1>
          <p className="lp-lead">RevCheck compares purchase orders, revisions, emails and drawings against the approved quotation, prices every difference, and follows the order through change requests, approvals and the final invoice.</p>
        </Reveal>
      </section>
      <nav className="lp-subnav" aria-label="Features">
        <div>{SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`} className={active === s.id ? 'on' : ''}>{s.title}</a>)}</div>
      </nav>

      {SECTIONS.map((s, i) => (
        <section key={s.id} id={s.id} className="lp-wrap lp-sec" aria-labelledby={`${s.id}-h`}>
          <div className="lp-2col">
            <div>
              <p className="lp-kicker">{String(i + 1).padStart(2, '0')} <s.icon size={14} style={{ verticalAlign: '-2px', marginLeft: 6 }} /></p>
              <h2 id={`${s.id}-h`} style={{ fontSize: 'clamp(28px,3.4vw,44px)' }}>{s.title}</h2>
              <p className="lp-lead" style={{ fontSize: 17 }}>{s.lead}</p>
              <ul className="lp-checks" style={{ marginTop: 24, marginBottom: 0 }}>
                {s.points.map((p) => <li key={p}><Check size={15} /><span>{p}</span></li>)}
              </ul>
            </div>
            <Reveal delay={80}><Panel kind={s.panel} /></Reveal>
          </div>
        </section>
      ))}

      <section className="lp-cta">
        <Reveal>
          <div className="lp-wrap">
            <h2>See it on your own orders</h2>
            <p style={{ marginTop: 16, fontSize: 19 }}>Upload one quotation and its purchase order; the first findings take minutes, not an ERP project.</p>
            <Link to="/register" className="lp-btn">{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Start free'} <ArrowRight size={16} /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
