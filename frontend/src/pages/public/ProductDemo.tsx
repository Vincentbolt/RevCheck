import { DemoPlayer } from '../../components/HomeShowcase';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Bot, ClipboardList, FileCheck2, FileText, Files, Mail, PencilRuler, Upload, Wallet, ListChecks,
  Check, Minus, type LucideIcon,
} from 'lucide-react';
import { Reveal } from '../../components/motion';

interface Step { key: string; tab: string; icon: LucideIcon; heading: string; summary: string; notes: string[] }

const STEPS: Step[] = [
  { key: 'upload', tab: 'Upload', icon: Upload, heading: 'Upload what the customer sent',
    summary: 'The quotation, the purchase order, its revision, the customer\'s email and the drawing are uploaded as one document set and linked to the same order.',
    notes: ['PDF, Excel, CSV, DOCX, TXT, EML and images are accepted; up to 25 MB per file by default.', 'Documents are categorised (quotation, purchase order, revised purchase order, customer amendment, engineering drawing…) so each one knows what it is being compared with.', 'Extraction runs asynchronously; you are notified when the order is ready to verify.'] },
  { key: 'extraction', tab: 'Extraction', icon: Bot, heading: 'Read every document, with a source for every value',
    summary: 'Commercial and technical values are extracted with the document, page and confidence they came from. Low-confidence values are marked for a person to confirm.',
    notes: ['Extraction uses the AI provider your organisation configured — or the deterministic mode, which sends nothing to an external service.', 'Nothing is accepted silently: an ambiguous line match becomes a task for a reviewer, not a guess.', 'You can correct any extracted value; the correction is audited.'] },
  { key: 'comparison', tab: 'Comparison', icon: ListChecks, heading: 'See exactly what changed, with evidence',
    summary: 'Deterministic rules compare the received values against the approved quotation. Every finding shows the expected value, the received value and where it came from.',
    notes: ['Findings are ranked by severity and routed to the role that owns the rule: sales, finance, quality or production.', 'Expected and received values sit side by side, so the conversation with the customer starts from the same page.', 'The rules are yours: tolerances, severities and approvers can be changed per organisation.'] },
  { key: 'exposure', tab: 'Exposure', icon: Wallet, heading: 'Put a number on it',
    summary: 'The financial engine calculates exposure, margin deterioration and recoverable charges in exact decimal arithmetic. No model is involved in the money.',
    notes: ['Exposure is the profit difference between the quoted order and what was actually received.', 'Margin deterioration is quoted margin minus current margin, in percentage points.', 'Orders below your margin target are flagged for finance before acceptance.'] },
  { key: 'change-invoice', tab: 'Change & invoice', icon: FileCheck2, heading: 'Cost it, approve it, bill it',
    summary: 'Unpriced requirements become a costed change request that is approved internally and by the customer, then reconciled on the invoice.',
    notes: ['The change request itemises the additional work and the charge; internal approval routes by role with a service level.', 'The customer\'s decision is recorded with its evidence, and the work is tracked until it is invoiced.', 'Invoice reconciliation flags approved work that is missing from the invoice, so it is billed before the invoice is issued.'] },
];

const DOCS: [LucideIcon, string, string][] = [
  [FileText, 'QT-2026-000042', 'Quotation · 3 lines · approved 05 Jan'],
  [ClipboardList, 'PO-ASH-2026107', 'Purchase order · 4 lines · received 12 Jan'],
  [Files, 'PO-ASH-2026107 · R1', 'Revised purchase order · received 20 Jan'],
  [Mail, 'Customer email', 'Additional requirements · 18 Jan'],
  [PencilRuler, 'DRG-0103', 'Engineering drawing · revision V1'],
];

function UploadPanel() {
  return (
    <div className="lp-mock">
      <div className="lp-mock-head"><b>Ashoka Precision Works · New order</b><span className="lp-badge">Step 1 of 5</span></div>
      {DOCS.map(([Icon, n, t]) => <div key={n} className="lp-doc"><Icon size={18} /><div><p>{n}</p><small>{t}</small></div><span className="lp-badge acc">Ready</span></div>)}
      <p className="lp-help" style={{ marginTop: 14 }}>All five documents are linked to order PO-ASH-2026107 and its quotation QT-2026-000042.</p>
    </div>
  );
}

function ExtractionPanel() {
  const rows = [
    ['Unit price · line 1', '₹135.00', 'PO R1 · p.1 · line 1', '96%'],
    ['Quantity · line 1', '10,000 PCS', 'PO R1 · p.1 · line 1', '98%'],
    ['Payment terms', '90 days', 'PO · p.1', '93%'],
    ['Delivery period', '30 days', 'PO · p.1', '91%'],
    ['Packaging', 'Export-grade seaworthy packing on disposable pallets', 'PO · p.1', '90%'],
    ['Additional requirements', 'Zinc-nickel coating · VCI bags · third-party inspection certificate · delivery brought forward by 10 days', 'Customer email · 18 Jan', '88%'],
    ['Drawing revision', 'V2', 'DRG-0103 · title block', '84%'],
  ];
  return (
    <div className="lp-mock">
      <div className="lp-mock-head"><b>Extracted values</b><span className="lp-badge">Step 2 of 5</span></div>
      <table className="lp-table"><thead><tr><th>Field</th><th>Value</th><th>Source</th><th>Confidence</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r[0]}>{r.slice(0, 3).map((c, i) => <td key={i}>{c}</td>)}<td><span className={`lp-badge${r[3] === '84%' ? '' : ' acc'}`}>{r[3] === '84%' ? `${r[3]} · confirm` : r[3]}</span></td></tr>
        ))}</tbody></table>
    </div>
  );
}

function ComparisonPanel() {
  const rows: [string, string, string, string, 'c' | 'h' | 'm'][] = [
    ['Unit price · line 1', '₹150.00', '₹135.00', 'PO R1 · p.1 · line 1', 'c'],
    ['Delivery period', '45 days', '30 days', 'PO · p.1', 'h'],
    ['Payment terms', '30 days', '90 days', 'PO · p.1', 'h'],
    ['Packaging', 'Standard packing', 'Export-grade seaworthy packing on disposable pallets', 'PO · p.1', 'm'],
    ['Additional requirements', 'Not quoted', 'Coating, VCI bags, inspection certificate, delivery 10 days earlier', 'Customer email · 18 Jan', 'h'],
  ];
  const sev = { c: ['CRITICAL', 'c'], h: ['HIGH', 'h'], m: ['MEDIUM', 'm'] } as const;
  return (
    <div className="lp-mock">
      <div className="lp-mock-head"><b>Findings · 5 open</b><span className="lp-badge">Step 3 of 5</span></div>
      <table className="lp-table"><thead><tr><th>Check</th><th>Expected · quotation</th><th>Received · PO, R1, email</th><th>Evidence</th><th>Severity</th></tr></thead>
        <tbody>{rows.map(([chk, exp, rec, ev, s]) => (
          <tr key={chk}>
            <td>{chk}</td><td>{exp}</td><td>{rec}</td><td className="lp-mut">{ev}</td>
            <td><span className={`lp-sev ${sev[s][1]}`}>{sev[s][0]}</span></td>
          </tr>
        ))}</tbody></table>
    </div>
  );
}

function ExposurePanel() {
  return (
    <div className="lp-mock">
      <div className="lp-mock-head"><b>Financial impact · PO-ASH-2026107</b><span className="lp-badge">Step 4 of 5 · calculated</span></div>
      <div className="lp-kv">
        <div><span>Revenue · quoted → received</span><b>₹15,00,000 <span className="lp-arrow">→</span> ₹13,50,000</b><small>Unit price 150.00 → 135.00 on 10,000 PCS</small></div>
        <div><span>Cost to deliver · quoted → current</span><b>₹11,00,000 <span className="lp-arrow">→</span> ₹12,00,000</b><small>Includes ₹1,00,000 for the additional requirements</small></div>
        <div><span>Gross profit · quoted → current</span><b className="bad">₹4,00,000 <span className="lp-arrow">→</span> ₹1,50,000</b></div>
        <div><span>Financial exposure</span><b className="bad">₹2,50,000</b><small>₹1,50,000 price reduction + ₹1,00,000 unpriced work</small></div>
        <div><span>Gross margin · quoted → current</span><b>26.67% <span className="lp-arrow">→</span> <span style={{ color: '#ff99ae' }}>11.11%</span></b><small>Profit ÷ revenue, before any approved change is billed</small></div>
        <div><span>Margin deterioration</span><b className="bad">15.56 pts</b><small>Flagged: below the 15% margin target</small></div>
      </div>
    </div>
  );
}

function ChangeInvoicePanel() {
  const items = [['Zinc-nickel coating on all units', '₹32,000'], ['Export packaging with VCI bags', '₹18,000'], ['Third-party inspection certificate', '₹22,000'], ['EN 10204 3.1 material certificates', '₹13,000']];
  const flow = ['COSTING_REQUIRED', 'PENDING_INTERNAL_APPROVAL', 'CUSTOMER_APPROVAL_PENDING', 'IMPLEMENTED', 'INVOICED'];
  return (
    <div className="lp-mock">
      <div className="lp-mock-head"><b>Change request CR-2026-000031 → Invoice INV-2026-000038</b><span className="lp-badge">Step 5 of 5</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <div>
          <p className="lp-kicker mut">Change request · proposed charge ₹85,000</p>
          <table className="lp-table" style={{ marginTop: 8 }}><thead><tr><th>Item</th><th>Charge</th></tr></thead>
            <tbody>{items.map(([t, v]) => <tr key={t}><td>{t}</td><td>{v}</td></tr>)}<tr><td><b>Approved by owner and accepted by the customer</b></td><td><b>₹85,000</b></td></tr></tbody></table>
          <div className="lp-chips">{flow.map((s) => <span key={s} style={{ color: 'var(--acc)', borderColor: 'var(--acc)' }}>{s}</span>)}</div>
        </div>
        <div>
          <p className="lp-kicker mut">Invoice reconciliation</p>
          <div className="lp-doc" style={{ marginTop: 8 }}><Check size={16} /><div><p>Order lines</p><small>₹13,50,000 · MATCHED</small></div></div>
          <div className="lp-doc"><Minus size={16} /><div><p>CR-2026-000031 · approved additional work</p><small>₹85,000 · MISSING_FROM_INVOICE → added before issue</small></div></div>
          <p style={{ fontSize: 14, marginTop: 14 }}>Recovered on this invoice <b style={{ fontWeight: 600 }}>₹85,000</b>. Margin after the approved change is billed: <b style={{ fontWeight: 600 }}>16.38%</b>. The remaining ₹15,000 of additional cost is absorbed as a commercial decision.</p>
        </div>
      </div>
    </div>
  );
}

const PANELS = [UploadPanel, ExtractionPanel, ComparisonPanel, ExposurePanel, ChangeInvoicePanel];

import { SectorExplorer, useSectorExample } from '../../components/SectorExplorer';

export default function ProductDemo() {
  const {query} = useSectorExample();
  const [step, setStep] = useState(0);
  useEffect(() => { document.title = 'Product demo — RevCheck'; }, []);
  const s = STEPS[step];
  const Panel = PANELS[step];
  return (
    <div>
      {query && <div style={{paddingTop:36}}><SectorExplorer /></div>}
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 48 }}>
        <Reveal>
          <p className="lp-kicker">Product demo</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>Walk one order from purchase order to invoice</h1>
          <p className="lp-lead">In the recorded precision engineering demo, follow a sample order for 500 machined flanges with the accepted quotation.</p>
        </Reveal>
        <div style={{ maxWidth: 960, margin: '32px auto 0' }}><DemoPlayer /></div>
      </section>

      <section className="lp-wrap" style={{ paddingBottom: 88 }} aria-label="Interactive walkthrough">
        <p className="lp-kicker">Interactive example · Illustrative figures</p>
        <div className="lp-steps" role="tablist" aria-label="Demo steps">
          {STEPS.map((st, i) => (
            <button key={st.key} type="button" role="tab" aria-selected={i === step} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : ''}
              onClick={() => setStep(i)}>
              <span>{i < step ? <Check size={11} style={{ verticalAlign: '-1px' }} /> : null} Step {i + 1}</span><b>{st.tab}</b>
            </button>
          ))}
        </div>

        <div className="lp-2col" style={{ marginTop: 24 }}>
          <div role="tabpanel" aria-labelledby={`demo-heading-${s.key}`}>
            <p className="lp-kicker">Step {step + 1} of 5 · {s.tab}</p>
            <h2 id={`demo-heading-${s.key}`} style={{ fontSize: 'clamp(24px,3vw,36px)', marginTop: 12 }}>{s.heading}</h2>
            <p style={{ fontSize: 17, lineHeight: 1.5, marginTop: 16 }}>{s.summary}</p>
            <ul className="lp-checks" style={{ marginTop: 28 }}>
              {s.notes.map((n) => <li key={n}><Check size={15} /><span>{n}</span></li>)}
            </ul>
            <div className="lp-callout" style={{ marginTop: 4 }}>
              <b>Illustrative example.</b> Names, documents and amounts are fictional and chosen to show the arithmetic. Your own documents will produce your own numbers.
            </div>
          </div>
          <div key={s.key}><Panel /></div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 32 }}>
          <button type="button" className="lp-btn lp-ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} style={step === 0 ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}>
            <ArrowLeft size={16} /> Back
          </button>
          {step < STEPS.length - 1
            ? <button type="button" className="lp-btn" onClick={() => setStep(step + 1)}>Next: {STEPS[step + 1].tab} <ArrowRight size={16} /></button>
            : <Link to={'/register'+query} className="lp-btn">{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Try it on your own orders'} <ArrowRight size={16} /></Link>}
        </div>
      </section>

      <section className="lp-cta">
        <Reveal>
          <div className="lp-wrap">
            <h2>Run it on your own orders</h2>
            <p style={{ marginTop: 16, fontSize: 19 }}> {import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'This demonstration is restricted to the workspace owner.' : 'Start with a 15-day free trial of 20 orders, or sign in if you already have an account.'}</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link to={'/register'+query} className="lp-btn">{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Start free'} <ArrowRight size={16} /></Link>
              <Link to="/login" className="lp-btn">Sign in</Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
