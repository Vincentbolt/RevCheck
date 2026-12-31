import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Reveal } from '../../components/motion';
import { currencySymbol } from '../../lib/format';

type Currency = 'INR' | 'USD';
interface Inputs { orderValue: string; unpricedPct: number; changePct: string; orders: string; minutes: string; hourly: string }

const EXAMPLE: Record<Currency, Inputs> = {
  INR: { orderValue: '200000', unpricedPct: 15, changePct: '2', orders: '60', minutes: '20', hourly: '500' },
  USD: { orderValue: '2500', unpricedPct: 15, changePct: '2', orders: '60', minutes: '20', hourly: '30' },
};
/** Listed monthly prices from the plans seed (V3__subscription_integrations_admin.sql). Taxes extra. */
const PLAN = {
  STARTER: { INR: 4999, USD: 99 },
  PROFESSIONAL: { INR: 12999, USD: 249 },
  BUSINESS: { INR: 29999, USD: 599 },
};
/** Fixed assumptions of this illustrative model, stated on screen rather than hidden. */
const TIME_SAVED = 0.5; // share of manual checking time removed by the automated first pass

const num = (s: string) => { const v = Number(s); return Number.isFinite(v) && v >= 0 ? v : 0; };
const invalid = (s: string) => s.trim() === '' || !Number.isFinite(Number(s)) || Number(s) < 0;

export default function RoiCalculator() {
  const [cur, setCur] = useState<Currency>('INR');
  const [inputs, setInputs] = useState<Inputs>(EXAMPLE.INR);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { document.title = 'ROI calculator — RevCheck'; }, []);

  const money = (n: number) => new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n);
  const int = (n: number) => new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: 0 }).format(n);
  const set = <K extends keyof Inputs>(k: K, v: Inputs[K]) => { setInputs((s) => ({ ...s, [k]: v })); setDirty(true); };

  // ── Pure client-side arithmetic on the visitor's inputs ──
  const orderValue = num(inputs.orderValue);
  const share = inputs.unpricedPct / 100;
  const changePct = num(inputs.changePct) / 100;
  const orders = num(inputs.orders);
  const minutes = num(inputs.minutes);
  const hourly = num(inputs.hourly);

  const affectedPerMonth = orders * share;
  const perAffectedOrder = orderValue * changePct;
  const unpricedAnnual = affectedPerMonth * perAffectedOrder * 12;
  const hoursSavedAnnual = orders * (minutes / 60) * TIME_SAVED * 12;
  const labourAnnual = hoursSavedAnnual * hourly;
  const benefit = unpricedAnnual + labourAnnual;
  const benefitPerOrder = share * perAffectedOrder + (minutes / 60) * TIME_SAVED * hourly;

  const planMonthly = PLAN.PROFESSIONAL[cur];
  const planAnnual = planMonthly * 12;
  const covers = benefit >= planAnnual && benefit > 0;
  const multiple = planAnnual > 0 ? benefit / planAnnual : 0;
  const breakevenOrders = benefitPerOrder > 0 ? Math.ceil(planMonthly / benefitPerOrder) : null;
  const businessMultiple = benefit / (PLAN.BUSINESS[cur] * 12);

  let volumeNote: string | null = null;
  if (orders > 2000) volumeNote = 'Above 2,000 orders a month requires the Enterprise plan (custom pricing), so the Professional comparison understates the plan cost for this volume.';
  else if (orders > 500) volumeNote = `Above 500 orders a month requires the Business plan (${money(PLAN.BUSINESS[cur])} per month, 2,000 orders). Against Business, the estimate is ${businessMultiple.toFixed(1)}× its annual list price.`;
  else if (orders <= 100) volumeNote = `At this volume the Starter plan (${money(PLAN.STARTER[cur])} per month, 100 orders) already covers the order count; Professional is compared here because it adds invoice reconciliation, the ROI dashboard and integrations.`;

  const field = (label: string, key: 'orderValue' | 'changePct' | 'orders' | 'minutes' | 'hourly', suffix: string, hint?: string) => (
    <div className="lp-field">
      <label htmlFor={`roi-${key}`}>{label}<b>{suffix}</b></label>
      <input id={`roi-${key}`} className="lp-input" inputMode="decimal" value={inputs[key]} aria-invalid={invalid(inputs[key])}
        onChange={(e) => set(key, e.target.value)} />
      {invalid(inputs[key]) ? <p className="lp-err">Enter zero or a positive number.</p> : hint ? <p className="lp-help">{hint}</p> : null}
    </div>
  );

  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 56 }}>
        <Reveal>
          <p className="lp-kicker">ROI calculator</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>What is an unpriced change worth over a year?</h1>
          <p className="lp-lead">Illustrative estimate based on your inputs. Enter your own order value, volume and review effort; the arithmetic runs in your browser and nothing is sent anywhere.</p>
          <div className="lp-toggle">
            <div>
              <span id="roi-currency-label">Currency</span>
              <div className="lp-seg" role="group" aria-labelledby="roi-currency-label">
                <button type="button" aria-pressed={cur === 'INR'} onClick={() => { setCur('INR'); if (!dirty) setInputs(EXAMPLE.INR); }}>₹ INR</button>
                <button type="button" aria-pressed={cur === 'USD'} onClick={() => { setCur('USD'); if (!dirty) setInputs(EXAMPLE.USD); }}>$ USD</button>
              </div>
            </div>
            <button type="button" className="lp-btn lp-ghost" style={{ height: 40 }} onClick={() => { setInputs(EXAMPLE[cur]); setDirty(false); }}><RotateCcw size={15} /> Reset to example values</button>
          </div>
        </Reveal>

        <div className="lp-calc">
          <div>
            <p className="lp-kicker mut" style={{ marginBottom: 20 }}>Your inputs</p>
            {field('Average monthly order value', 'orderValue', currencySymbol(cur), `Typical value of one customer order, in ${cur === 'INR' ? 'rupees' : 'US dollars'}.`)}
            <div className="lp-field">
              <label htmlFor="roi-unpriced">Orders with an unpriced change<b>{inputs.unpricedPct}%</b></label>
              <input id="roi-unpriced" className="lp-range" type="range" min={0} max={100} step={1} value={inputs.unpricedPct}
                aria-valuetext={`${inputs.unpricedPct} percent of orders`} onChange={(e) => set('unpricedPct', Number(e.target.value))} />
              <p className="lp-help">Share of orders where the customer asked for something that was never priced.</p>
            </div>
            {field('Average value of an unpriced change', 'changePct', '% of order value', 'How much of the order value the unpriced work typically represents.')}
            {field('Orders per month', 'orders', 'orders')}
            {field('Manual checking time per order', 'minutes', 'minutes', 'Time a person spends comparing one PO with its quotation today.')}
            {field('Loaded hourly cost of the reviewer', 'hourly', `${currencySymbol(cur)}/hour`, 'Salary plus overhead, in the same currency as the order value.')}
          </div>

          <div>
            <p className="lp-kicker" style={{ marginBottom: 20 }}>Illustrative estimate based on your inputs</p>
            <div className="lp-out" aria-live="polite">
              <div>
                <span>Annual unpriced work recovered</span>
                <b>{money(unpricedAnnual)}</b>
                <small>{int(affectedPerMonth)} orders a month × {money(perAffectedOrder)} unpriced each × 12. Assumes the value found is billed and paid in full.</small>
              </div>
              <div>
                <span>Annual review hours saved</span>
                <b>{int(hoursSavedAnnual)} h</b>
                <small>{int(orders)} orders × {inputs.minutes || 0} min × {Math.round(TIME_SAVED * 100)}% × 12. The first pass is automated; exceptions are still reviewed by people.</small>
              </div>
              <div>
                <span>Estimated annual benefit</span>
                <b>{money(benefit)}</b>
                <small>{money(unpricedAnnual)} unpriced work + {money(labourAnnual)} review time ({int(hoursSavedAnnual)} h × {money(hourly)}).</small>
              </div>
              <div>
                <span>Break-even vs the Professional plan</span>
                <b className={covers ? 'ok' : ''}>{benefit <= 0 ? '—' : covers ? `${multiple.toFixed(1)}× the plan cost` : `${Math.round(multiple * 100)}% of the plan cost`}</b>
                <small>
                  {money(benefit)} a year against {money(planAnnual)} ({money(planMonthly)} × 12, listed price, taxes extra).
                  {covers ? ' The estimate covers the plan.' : ' The estimate does not cover the plan yet.'}
                  {breakevenOrders !== null && <> Break-even at about {int(breakevenOrders)} orders a month at these values.</>}
                </small>
              </div>
            </div>
            {volumeNote && <p className="lp-help" style={{ marginTop: 14 }}>{volumeNote}</p>}
            <div className="lp-callout">
              <b>This is arithmetic on your assumptions, not a promise.</b> The model assumes every unpriced change is billed and paid, and that {Math.round(TIME_SAVED * 100)}% of the manual checking time is removed. Inside RevCheck, a benefit appears on the ROI dashboard only after a finance user verifies it.
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to="/register" className="lp-btn">{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Try it on 20 orders, free'} <ArrowRight size={16} /></Link>
              <Link to="/pricing" className="lp-btn lp-ghost">See plan details</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 24, paddingBottom: 96 }} aria-labelledby="formula-h">
        <p className="lp-kicker mut">Formulas</p>
        <h2 id="formula-h" style={{ fontSize: 'clamp(24px,3vw,36px)' }}>How the numbers are derived</h2>
        <div className="lp-code" style={{ marginTop: 24 }}>
          <p>{'=>'} unpriced value per affected order = monthly order value × (average unpriced change % ÷ 100)</p>
          <p>{'=>'} annual unpriced work recovered = orders per month × (orders with unpriced changes % ÷ 100) × unpriced value per affected order × 12</p>
          <p>{'=>'} annual review hours saved = orders per month × (minutes per order ÷ 60) × {Math.round(TIME_SAVED * 100)}% × 12</p>
          <p>{'=>'} estimated annual benefit = annual unpriced work recovered + annual review hours saved × hourly cost</p>
          <p>{'=>'} break-even multiple = estimated annual benefit ÷ (Professional plan monthly list price × 12)</p>
          <p>{'=>'} break-even volume = Professional plan monthly list price ÷ (benefit per order), rounded up</p>
        </div>
        <p className="lp-help" style={{ marginTop: 16, maxWidth: 760 }}>Plan prices are the listed monthly prices from the pricing page (₹12,999 or $249 for Professional); taxes extra. The calculator does not model the share of changes you choose to absorb commercially, payment delays or the cost of performing extra work, all of which reduce the realisable benefit.</p>
      </section>
    </div>
  );
}
