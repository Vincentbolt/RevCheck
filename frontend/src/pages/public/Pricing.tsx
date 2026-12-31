import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, Check, Minus, Plus } from 'lucide-react';
import { Reveal } from '../../components/motion';

type Code = 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';
type Currency = 'INR' | 'USD';
type Billing = 'monthly' | 'annual';

interface Plan { code: Code; name: string; inr: number; usd: number; features: string[] }

/** Plans exactly as seeded in V3__subscription_integrations_admin.sql: names, list prices, order volumes and feature lines. */
const PLANS: Plan[] = [
  { code: 'FREE', name: 'Free evaluation', inr: 0, usd: 0, features: ['20 evaluation orders in total', 'Document upload and extraction', 'Quote-to-PO verification', 'Financial exposure calculation', 'Email support'] },
  { code: 'STARTER', name: 'Starter', inr: 4999, usd: 99, features: ['100 orders per month', 'Everything in Free evaluation', 'Change request management', 'Approval workflows', 'CSV and PDF reports', 'Standard support'] },
  { code: 'PROFESSIONAL', name: 'Professional', inr: 12999, usd: 249, features: ['500 orders per month', 'Everything in Starter', 'Invoice reconciliation and revenue recovery', 'Webhooks and REST API', 'Customer-specific business rules', 'ROI dashboard', 'Priority support'] },
  { code: 'BUSINESS', name: 'Business', inr: 29999, usd: 599, features: ['2,000 orders per month', 'Everything in Professional', 'RevCheck Copilot assistant', 'Scheduled reports', 'Organization-level reporting', 'Dedicated onboarding'] },
  { code: 'ENTERPRISE', name: 'Enterprise', inr: 0, usd: 0, features: ['Unlimited orders', 'Everything in Business', 'ERP connector setup by agreement', 'Custom rule packages', 'Audit exports and identity requirements review', 'SLA and dedicated success manager'] },
];
const PARENT: Record<Code, Code | null> = { FREE: null, STARTER: 'FREE', PROFESSIONAL: 'STARTER', BUSINESS: 'PROFESSIONAL', ENTERPRISE: 'BUSINESS' };
const SUPPORT = new Set(['Email support', 'Standard support', 'Priority support', 'SLA and dedicated success manager']);
const ORDERS_LINE = /^(20 evaluation|100 orders|500 orders|2,000 orders|Unlimited orders)/;
const INHERITANCE = /^Everything in /;

/** Features a plan effectively includes, following the "Everything in <plan>" lines down the chain. */
function resolved(code: Code): Set<string> {
  const out = new Set<string>();
  let c: Code | null = code;
  while (c) {
    PLANS.find((p) => p.code === c)?.features.forEach((f) => { if (!INHERITANCE.test(f)) out.add(f); });
    c = PARENT[c];
  }
  return out;
}
const INCLUDED: Record<Code, Set<string>> = Object.fromEntries(PLANS.map((p) => [p.code, resolved(p.code)])) as Record<Code, Set<string>>;
const ROWS: string[] = [];
PLANS.forEach((p) => p.features.forEach((f) => {
  if (!ORDERS_LINE.test(f) && !SUPPORT.has(f) && !INHERITANCE.test(f) && !ROWS.includes(f)) ROWS.push(f);
}));
const SUPPORT_BY_PLAN: Record<Code, string> = { FREE: 'Email support', STARTER: 'Standard support', PROFESSIONAL: 'Priority support', BUSINESS: 'Priority support', ENTERPRISE: 'SLA and dedicated success manager' };

const FAQ = [
  ['How do I start, and what does the free evaluation include?',
    'Every new organisation starts on the Free evaluation plan when you sign up: 20 evaluation orders in total, with document upload and rules-based extraction (AI optional), quote-to-PO verification and financial exposure calculation. No payment details are needed to begin.'],
  ['What counts as an order?',
    'Each purchase order you bring into RevCheck for analysis counts as one order. Paid plans include their order volume per calendar month; the Free evaluation counts its 20 orders in total rather than per month.'],
  ['What happens when I reach my plan\'s order volume?',
    'Analysing further orders is paused until the plan is upgraded. There are no per-order overage charges; the next order simply needs a plan with a larger volume.'],
  ['How does annual billing work?',
    'Annual prepayment takes 15% off twelve monthly fees. Order allowances still apply each month. Taxes and any additional discounts are calculated separately.'],
  ['Do the prices include taxes?',
    'No. These are listed prices; taxes extra. The India (₹) and international (US$) prices are regional list prices, not currency conversions.'],
  ['Can I change or cancel my plan later?',
    'Yes. Paid plans can be changed from the subscription settings in the app, and a subscription can be cancelled to end at the close of the current period. Enterprise plans are provisioned by the RevCheck team, so contact sales for that tier.'],
];

function Faq() {
  const [open, setOpen] = useState<number>(-1);
  return (
    <div className="lp-acc">
      {FAQ.map(([q, a], i) => (
        <div key={q}>
          <button type="button" aria-expanded={open === i} aria-controls={`pricing-faq-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
            {q}{open === i ? <Minus size={18} /> : <Plus size={18} />}
          </button>
          {open === i && <div id={`pricing-faq-${i}`}><p>{a}</p></div>}
        </div>
      ))}
    </div>
  );
}

export default function Pricing() {
  const [billing, setBilling] = useState<Billing>('monthly');
  const [cur, setCur] = useState<Currency>('INR');
  useEffect(() => { document.title = 'Pricing — RevCheck'; }, []);
  const money = (n: number) => new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
  const listPrice = (p: Plan) => (cur === 'INR' ? p.inr : p.usd) * (billing === 'annual' ? 12 * 0.85 : 1);

  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 56 }}>
        <Reveal>
          <p className="lp-kicker">Pricing</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>Published plans, priced by order volume</h1>
          <p className="lp-lead">Start with a free evaluation of 20 orders. Move to a paid plan when your order volume or your needs — change management, invoice reconciliation, integrations — grow into it.</p>
          <div className="lp-toggle">
            <div>
              <span id="billing-label">Billing</span>
              <div className="lp-seg" role="group" aria-labelledby="billing-label">
                <button type="button" aria-pressed={billing === 'monthly'} onClick={() => setBilling('monthly')}>Monthly</button>
                <button type="button" aria-pressed={billing === 'annual'} onClick={() => setBilling('annual')}>Annual</button>
              </div>
            </div>
            <div>
              <span id="currency-label">Currency</span>
              <div className="lp-seg" role="group" aria-labelledby="currency-label">
                <button type="button" aria-pressed={cur === 'INR'} onClick={() => setCur('INR')}>₹ INR</button>
                <button type="button" aria-pressed={cur === 'USD'} onClick={() => setCur('USD')}>$ USD</button>
              </div>
            </div>
            <p className="lp-mut" style={{ fontSize: 14, margin: 0 }}>Listed prices; taxes extra; annual billing available.</p>
          </div>
        </Reveal>

        <div className="lp-plans">
          {PLANS.map((p) => {
            const free = p.code === 'FREE';
            const custom = p.code === 'ENTERPRISE';
            const own = p.features.filter((f) => !ORDERS_LINE.test(f) && !INHERITANCE.test(f) && !SUPPORT.has(f));
            const inherit = p.features.find((f) => INHERITANCE.test(f));
            const support = SUPPORT_BY_PLAN[p.code];
            return (
              <div key={p.code} className={`lp-plan${p.code === 'PROFESSIONAL' ? ' hl' : ''}`}>
                {p.code === 'PROFESSIONAL' && <span className="lp-badge acc">Benchmarked in the ROI calculator</span>}
                <h3>{p.name}</h3>
                <div className="lp-price" aria-label={free ? 'Free' : custom ? 'Custom pricing' : `${money(listPrice(p))} per ${billing === 'annual' ? 'year' : 'month'}, listed price`}>
                  {free ? <><b>{money(0)}</b><span>for 20 orders</span></>
                    : custom ? <><b style={{ fontSize: 26 }}>Custom</b></>
                    : billing === 'monthly' ? <><b>{money(listPrice(p))}</b><span>/ month</span></>
                    : <><b style={{ fontSize: 24 }}>{money(listPrice(p))}</b><span>/ year</span></>}
                </div>
                <p className="lp-orders lp-mut">
                  {custom ? 'Unlimited orders. Provisioned by the RevCheck team.'
                    : billing === 'annual' && !free ? 'Includes a 15% annual discount. Taxes extra.'
                    : free ? '20 evaluation orders in total. No payment details needed to begin.'
                    : 'Listed monthly price; taxes extra.'}
                </p>
                <ul className="lp-checks">
                  {inherit && <li className="mut">{inherit}, including:</li>}
                  {own.map((f) => <li key={f}><Check size={15} /><span>{f}</span></li>)}
                  {support && <li><Check size={15} /><span>{support}</span></li>}
                </ul>
                <div style={{ marginTop: 'auto' }}>
                  {custom
                    ? <Link to="/contact" className="lp-btn lp-ghost" style={{ width: '100%' }}>Contact sales</Link>
                    : <Link to="/register" className="lp-btn" style={{ width: '100%' }}>{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : free ? 'Start free' : `Start with ${p.name}`} <ArrowRight size={16} /></Link>}
                </div>
              </div>
            );
          })}
        </div>
        <p className="lp-help" style={{ marginTop: 16 }}>Orders are counted per calendar month on paid plans. When a plan's volume is reached, analysing further orders waits until you upgrade — there are no overage charges. Enterprise is provisioned by the RevCheck team.</p>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 56 }} aria-labelledby="compare-h">
        <Reveal>
          <p className="lp-kicker mut">Feature comparison</p>
          <h2 id="compare-h" style={{ fontSize: 'clamp(28px,3.4vw,44px)' }}>Everything in the plan below, plus</h2>
        </Reveal>
        <div style={{ overflowX: 'auto', marginTop: 36 }}>
          <table className="lp-table" style={{ minWidth: 820 }}>
            <thead>
              <tr>
                <th style={{ minWidth: 240 }}>Feature</th>
                {PLANS.map((p) => <th key={p.code}>{p.name}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Orders included</td>
                {PLANS.map((p) => <td key={p.code} style={{ whiteSpace: 'nowrap' }}>{p.features[0].replace(' in total', '').replace(' per month', ' / month')}</td>)}
              </tr>
              {ROWS.map((f) => (
                <tr key={f}>
                  <td>{f}</td>
                  {PLANS.map((p) => (
                    <td key={p.code}>{INCLUDED[p.code].has(f)
                      ? <span className="yes" role="img" aria-label="Included"><Check size={15} /></span>
                      : <span className="no" role="img" aria-label="Not included"><Minus size={15} /></span>}</td>
                  ))}
                </tr>
              ))}
              <tr>
                <td>Support</td>
                {PLANS.map((p) => <td key={p.code}>{SUPPORT_BY_PLAN[p.code]}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 24 }} aria-labelledby="roi-h">
        <Reveal>
          <div className="lp-callout" style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <Calculator size={20} style={{ color: 'var(--acc)', flex: 'none', marginTop: 2 }} />
            <div style={{ flex: 1, minWidth: 260 }}>
              <b>Will it pay for itself?</b> Enter your order value, order volume and review time in the ROI calculator for an illustrative estimate against the Professional plan price. It is arithmetic on your inputs, not a promise — inside the product, benefits count only after your finance team verifies them.
            </div>
            <Link to="/roi-calculator" className="lp-btn lp-ghost" style={{ height: 40 }}>Open the ROI calculator <ArrowRight size={16} /></Link>
          </div>
        </Reveal>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 24, paddingBottom: 96 }} aria-labelledby="faq-h">
        <Reveal>
          <p className="lp-kicker mut">Questions</p>
          <h2 id="faq-h" style={{ fontSize: 'clamp(28px,3.4vw,44px)' }}>Pricing questions</h2>
        </Reveal>
        <Faq />
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 40 }}>
          <Link to="/register" className="lp-btn">{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Start free'} <ArrowRight size={16} /></Link>
          <Link to="/contact" className="lp-btn lp-ghost">Talk to sales</Link>
        </div>
      </section>
    </div>
  );
}
