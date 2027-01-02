import { professional } from '../../lib/plans';
import { SectorExplorer, useSectorExample } from '../../components/SectorExplorer';
import { OrderStory, ProductVideo } from '../../components/HomeShowcase';
import { OrderMotif } from '../../components/OrderMotif';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Building2, ClipboardList, FileSearch, GitPullRequestArrow, Receipt, ShieldCheck, Wallet, AlertTriangle,
  Bot, KeyRound, ScrollText, Eye, Webhook, Mail, Factory, Search, CheckCircle2, type LucideIcon,
} from 'lucide-react';
import { Reveal } from '../../components/motion';
import { ChangeReview } from '../../components/ChangeReview';
import { HomeWorkflow } from '../../components/HomeWorkflow';
import '../../styles/home.css';

const STEPS = [
  { title: 'Upload what the customer sent', desc: 'Review extracted order fields against the source. Rules run by default. AI is optional and drawing geometry requires engineering review.', log: ['PO-ASH-2026107 · 4 lines · review required', 'Linked to quotation QT-2026-000042', 'Revision R1 received on 20 Jan'] },
  { title: 'See exactly what changed', desc: 'Deterministic rules compare the order against the customer-accepted quotation. Every finding shows the expected value, the received value and the evidence.', log: ['CRITICAL · unit price 150.00 → 135.00', 'HIGH · delivery 45 → 30 days', 'HIGH · payment 30 → 90 days'] },
  { title: 'Protect the margin', desc: 'Financial exposure is calculated, not guessed. Changes become costed requests, approvals route to the right team, and invoices are reconciled against what was approved.', log: ['Potential price gap ₹7,500', 'Extra work approved ₹12,000', 'Extra work linked to invoice'] },
];
const FEATURES: [LucideIcon, string, string][] = [
  [FileSearch, 'Multi-document intelligence', 'Check quoted terms against order fields and review supporting documents.'],
  [Wallet, 'Financial impact engine', 'Exposure, margin deterioration and recoverable charges in exact decimal arithmetic.'],
  [GitPullRequestArrow, 'Post-order change control', 'Detect, cost, approve and track every customer change to the invoice.'],
  [Receipt, 'Unbilled work detection', 'Reconcile recorded invoices or mapped Tally CSVs against approved changes.'],
  [Bot, 'Extraction review', 'Review extracted fields alongside the source and correct them before creating an order.'],
  [ShieldCheck, 'Organization workspaces', 'Switch between organizations and assign access by role.'],
  [ScrollText, 'Activity history', 'Review decisions, approval events and field corrections.'],
  [Webhook, 'Open integration', 'REST API, signed webhook tests and CSV or Excel imports.'],
];

function Headline() {
  const lines = ['Catch order changes', 'before they cost you.'];
  let index = 0;
  return <h1 aria-label={lines.join(' ')}>{lines.map(line =>
    <span key={line} aria-hidden="true" className="rc-line">{line.split(' ').map(word =>
      <span key={word} className="rc-word">{[...word].map((letter,i) =>
        <span key={i} style={{ animationDelay: (index++ * 18.54) + 'ms' }}>{letter}</span>)}</span>
    )}</span>)}</h1>;
}


export default function Landing() {
  const {query} = useSectorExample();
  const restricted = import.meta.env.VITE_PRIVATE_DEMO === 'true';
  useEffect(() => { document.title = 'RevCheck — Order verification for manufacturers'; }, []);
  return (
    <div>
      <section className="rc-hero">
        <div className="lp-wrap">
          <a href="#sectors" className="rc-kicker"><span /> Order verification across five industries <ArrowRight size={14}/></a>
          <Headline />
          <p>Compare each purchase order with the customer-accepted quote. Catch price gaps, track revisions and bill for extra work.</p>
          <Link to="/pricing" className="lp-mut">Professional · ₹{professional.inr.toLocaleString('en-IN')}/month · {professional.seats} users →</Link>
          <div className="rc-actions">
            {restricted ? <a href="#change-review" className="lp-btn">Try AI review <ArrowRight size={16}/></a>
              : <Link to={'/register'+query} className="lp-btn">Start 15-day free trial <ArrowRight size={16}/></Link>}
            <Link to={'/demo'+query} className="lp-btn lp-ghost">View demo <ClipboardList size={16}/></Link>
            {!restricted && <Link to="/contact">Talk to sales</Link>}
          </div>
        </div>
      </section>
      <SectorExplorer />
      <div className="lp-wrap"><HomeWorkflow /></div>
      <ChangeReview />


      <section id="workflow" className="lp-wrap" style={{ paddingTop: 80 }}>
        <Reveal><h2>Read. Compare. Recover.</h2></Reveal>
        <div className="lp-cells" style={{ '--n': 3 } as React.CSSProperties}>
          {STEPS.map((s, i) => (
            <div key={s.title}>
              <span className="lp-num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p className="lp-mut">{s.desc}</p>
              <div className="lp-code">{s.log.map((line) => <p key={line}>{'=>'} {line}</p>)}</div>
            </div>
          ))}
        </div>
      </section>

      <ProductVideo />

      <section className="order-band">
        <div className="lp-wrap">
          <div><h2>One order.<br/>Every revision.</h2>
          <Link className="lp-btn" to="/features">Explore verification <ArrowRight size={16}/></Link></div>
          <OrderMotif />
        </div>
      </section>

      <section id="platform" className="lp-wrap" style={{ paddingTop: 112 }}>
        <Reveal>
          <h2 style={{ maxWidth: 760 }}>The five questions every manufacturer asks about every order</h2>
          <div className="lp-cells" style={{ '--n': 5 } as React.CSSProperties}>
            {['Are we manufacturing exactly what the customer agreed to buy?', 'Are we charging correctly for everything we provide?', 'Has the customer added requirements we have not priced?', 'Are we still making the profit we expected?', 'Have we invoiced and recovered all approved additional work?'].map((q, i) => (
              <div key={q}><span className="lp-num">{i + 1}</span><h3 style={{ fontSize: 17 }}>{q}</h3><p className="lp-mut" style={{ fontSize: 14 }}></p></div>
            ))}
          </div>
        </Reveal>
      </section>

      <OrderStory />

      <section id="security" className="lp-wrap" style={{ paddingTop: 112, paddingBottom: 112 }}>
        <Reveal><h2>Engineering you can audit</h2></Reveal>
        <div className="lp-cells" style={{ '--n': 4 } as React.CSSProperties}>
          {FEATURES.map(([Icon, title, desc]) => <div key={title}><Icon size={22} /><h3>{title}</h3><p className="lp-mut">{desc}</p></div>)}
        </div>
      </section>

      <section className="lp-wrap sx-proof" aria-label="Product comparison">
        <Reveal>
          <p className="lp-kicker">How RevCheck fits</p>
          <h2>Follow the change beyond the PO.</h2>
          <div className="lp-cells" style={{ '--n': 3 } as React.CSSProperties}>
            <div><h3>Before</h3><p>Search email for the accepted price, confirm a revision by phone and remind accounts to bill it.</p></div>
            <div><h3>With RevCheck</h3><p>Compare the accepted quote, route exceptions, record the customer decision and check approved charges against the invoice.</p></div>
            <div><h3>Alongside accounting</h3><p>Keep your ledger. Import a mapped Tally invoice CSV and review any missed approved extras on Professional.</p></div>
          </div>
          <details><summary>How does this compare with other tools?</summary>
            <p><a href="https://help.tallysolutions.com/sales-order-outstandings/">TallyPrime</a> tracks outstanding orders. <a href="https://www.usebourne.com/solutions/manufacturing/purchase-order-review/">Bourne</a> compares incoming orders with accepted offers. In RevCheck, follow a costed change through approval, invoicing and recorded payment. Compare all three on one real order before choosing.</p>
          </details>
          <details><summary>How can we test the value?</summary><p>Time your normal review and repeat it here, including corrections. Ask finance to confirm any additional charge collected. A flagged difference alone is not a saving.</p></details>
          <details><summary>What can I try for free?</summary><p>The 15-day trial includes two users and 20 orders total. Upload documents, check extracted fields and compare a customer PO with the accepted quote. No card required. Approval workflows start on Starter. Invoice reconciliation starts on Professional.</p>
            {restricted && <p>This private demo does not accept public registrations.</p>}
          </details>
          <details><summary>Who controls commercial decisions?</summary><p>Your team reviews uncertain fields and decides how to handle each exception. Changes, approvals and corrections leave a history for review.</p></details>
        </Reveal>
      </section>
      <section className="lp-cta" id="contact">
        <OrderMotif orbit />
        <Reveal>
          <div className="lp-wrap">
            <h2>Check your first order</h2>
            <p style={{ marginTop: 16, fontSize: 19 }}>Start with a quote and a customer PO.</p>
            <Link to={(restricted ? '/demo' : '/register') + query} className="lp-btn">{restricted ? 'Explore the demo' : 'Start 15-day free trial'} <ArrowRight size={16} /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
