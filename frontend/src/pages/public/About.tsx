import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, ClipboardCheck, Coins, Database, FileSearch, MailX, Wallet, type LucideIcon } from 'lucide-react';
import { Reveal } from '../../components/motion';

const PRINCIPLES: [LucideIcon, string, string][] = [
  [FileSearch, 'Explainability', 'Every extracted value carries its source document, page and confidence. Every finding shows the expected value, the received value and the evidence. If the system cannot show why, it should not say so.'],
  [ClipboardCheck, 'Humans approve', 'Optional AI assists with extraction and explanations. It never approves, decides or signs. Approvals route to people with a service level and escalation, and the customer\'s decision is recorded by a person.'],
  [Wallet, 'Deterministic money', 'Exposure, margin deterioration and recoverable charges are computed by code in exact decimal arithmetic. A language model is never asked for a number that will be billed.'],
  [Database, 'Tenant isolation', 'Every record belongs to an organisation, and access is scoped in the data layer: an identifier from another organisation resolves to not found, not to a permission prompt.'],
  [Coins, 'Verified ROI only', 'A benefit appears on the ROI dashboard only after a finance user verifies it. Until then it is pending verification — savings are counted when they are confirmed, not when they are detected.'],
  [MailX, 'No autonomous external communication', 'RevCheck never emails, messages or calls your customers on its own. Account notifications and sales enquiries can reach your team by email.'],
];

export default function About() {
  useEffect(() => { document.title = 'About — RevCheck'; }, []);
  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 56 }}>
        <Reveal>
          <p className="lp-kicker">About</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>Order intelligence a manufacturer can audit</h1>
          <p className="lp-lead">RevCheck is developed by <span className="ph">[Operating company]</span>. It exists because the money a manufacturer loses on an order is usually decided in the documents — the purchase order, its revisions, the customer\'s emails — long before anyone notices it in the accounts.</p>
        </Reveal>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 32 }} aria-labelledby="story-h">
        <Reveal>
          <p className="lp-kicker mut">The story</p>
          <h2 id="story-h" style={{ fontSize: 'clamp(28px,3.4vw,44px)' }}>Win the work with a quotation. Lose the margin in the documents.</h2>
        </Reveal>
        <div className="lp-prose" style={{ marginTop: 28 }}>
          <p>Manufacturers of engineered and made-to-order products win work with a quotation. The customer\'s purchase order, its revisions, emails, drawings and bills of materials then arrive as a separate document set that frequently disagrees with that quotation: price, quantity, material, drawing revision, payment terms, delivery period, or extra requirements that were never priced.</p>
          <p>Today the check is manual, depends on one experienced person, and stops at order acceptance. Changes after acceptance, unpriced extras and invoice leakage are rarely reconciled back to what was approved. The result is quiet: a margin that erodes one purchase order at a time and shows up only when the job is costed after the fact.</p>
          <p>RevCheck automates the comparison — extracting the data with AI or a deterministic mode, checking it with rules, and pricing every difference with an exact-decimal financial engine — and then follows the order through changes, approvals, invoicing and verified ROI. It starts from the quotation, puts a money value on every discrepancy, and can be adopted by a single manager at a published price, beside any ERP.</p>
        </div>
      </section>

      <section className="lp-wrap lp-sec" aria-labelledby="principles-h">
        <Reveal>
          <p className="lp-kicker mut">Principles</p>
          <h2 id="principles-h" style={{ fontSize: 'clamp(28px,3.4vw,44px)' }}>Six rules we build by</h2>
        </Reveal>
        <div className="lp-cells" style={{ '--n': 3 } as React.CSSProperties}>
          {PRINCIPLES.map(([Icon, title, desc]) => <div key={title}><Icon size={22} /><h3 style={{ fontSize: 19 }}>{title}</h3><p className="lp-mut" style={{ fontSize: 14.5 }}>{desc}</p></div>)}
        </div>
      </section>

      <section className="lp-wrap lp-sec" aria-labelledby="limits-h">
        <Reveal>
          <p className="lp-kicker mut">What we do not do</p>
          <h2 id="limits-h" style={{ fontSize: 'clamp(28px,3.4vw,44px)' }}>Stated plainly</h2>
        </Reveal>
        <div className="lp-2col">
          <ul className="lp-checks" style={{ marginTop: 0 }}>
            {['We do not publish customers, revenue or savings figures we cannot substantiate. Case notes will appear here when customers agree to be named and the numbers are measured.',
              'We do not present integration presets as certified connectors: they are provided in the product and should be confirmed on your system during a pilot.',
              'We do not present industry notes as research findings. They are working hypotheses being validated in discovery calls.',
              'We do not let a model produce money, approve a change, or invent a record. Copilot answers from your records and cites them, or says it cannot answer.'].map((t) => <li key={t}><Bot size={15} /><span>{t}</span></li>)}
          </ul>
          <div>
            <p className="lp-kicker mut">Also on this site</p>
            <div className="lp-chips">
              {[['Product features', '/features'], ['Industries', '/industries'], ['Pricing', '/pricing'], ['ROI calculator', '/roi-calculator'], ['Walkthrough', '/demo'], ['FAQ', '/faq'], ['Privacy notice', '/privacy'], ['Terms of use', '/terms']].map(([l, h]) => (
                <Link key={h} to={h} className="lp-badge">{l}</Link>))}
            </div>
            <p className="lp-help" style={{ marginTop: 20 }}>Questions about who builds RevCheck, how it is hosted, or what it would take to run it inside your network? <Link to="/contact" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Contact sales</Link> and we will answer them directly rather than with a brochure.</p>
          </div>
        </div>
      </section>

      <section className="lp-cta">
        <Reveal>
          <div className="lp-wrap">
            <h2>Judge it on one of your own orders</h2>
            <p style={{ marginTop: 16, fontSize: 19 }}>Upload a quotation and the purchase order your customer actually sent. The first findings take minutes.</p>
            <Link to="/register" className="lp-btn">{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Start free'} <ArrowRight size={16} /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
