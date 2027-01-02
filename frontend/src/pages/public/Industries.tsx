import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { Reveal } from '../../components/motion';

interface Industry {
  name: string; products: string; docs: string; changes: string[]; rules: string[];
  /** 1 = rule templates prioritised (initial focus); 2, 3 = later sequencing; null = working hypothesis not yet in the validated segmentation. */
  priority: 1 | 2 | 3 | null;
}

/**
 * Industry notes follow documentation/commercial/market-and-icp.md (typical document sets and common discrepancies are
 * working hypotheses to validate in discovery). Rule names are the product's default verification rules.
 */
const INDUSTRIES: Industry[] = [
  { name: 'Precision engineering', priority: 1,
    products: 'CNC-machined components for automotive, aerospace, medical and industrial OEMs',
    docs: 'RFQ, quotation, PO, drawing with revision block, tolerance notes, material certificates, delivery schedule',
    changes: ['Drawing revision mismatch', 'Tolerance or finish not priced', 'Material grade substitution', 'Quantity-break pricing', 'Penalty clauses'],
    rules: ['Drawing revision changed', 'Tolerances changed', 'Finish / surface treatment changed', 'Material specification changed'] },
  { name: 'Electrical equipment', priority: 1,
    products: 'Switchgear parts, transformers, coils, connectors, wiring harnesses, control panels; PCB assemblies, cable assemblies and box-builds',
    docs: 'Quotation, PO, specification sheets, test requirements, standards certificates, BOM, approved vendor list, build schedules',
    changes: ['Test and certification costs missing', 'Copper or steel price-adjustment clauses', 'Component substitution and BOM revision drift', 'Minimum order quantity against call-off quantities', 'NRE, tooling and currency clauses'],
    rules: ['Unit price variance', 'Currency mismatch', 'Delivery period reduced', 'Customer part number unmapped'] },
  { name: 'Automotive components', priority: 1,
    products: 'Tier-2 and tier-3 suppliers of castings, forgings, machined parts and sub-assemblies',
    docs: 'Supplier portals, schedules, PO, engineering change notices, PPAP records, commercial agreements',
    changes: ['Annual price-down not reflected', 'Volume variance against the schedule', 'Tooling amortisation', 'Freight and payment terms'],
    rules: ['Unit price variance', 'Quantity mismatch', 'Payment terms changed', 'Freight responsibility changed'] },
  { name: 'Packaging', priority: 1,
    products: 'Corrugated boxes, flexible packaging, labels, injection-moulded containers',
    docs: 'Dieline drawings, quotation, PO, artwork, material specifications, volume commitments',
    changes: ['Artwork or dieline revision', 'Volume commitments against price breaks', 'Wastage allowances', 'Delivery schedules'],
    rules: ['Drawing revision changed', 'Quantity mismatch', 'Delivery period reduced'] },
  { name: 'Apparel & textile exports', priority: 1,
    products: 'Yarn, fabric and made-up textile exporters',
    docs: 'Order sheets, quotation, lab-dip and quality parameters, packing lists, letter of credit or payment terms',
    changes: ['Quality parameter changes', 'Packing instructions', 'Delivery window against season', 'Payment terms', 'Currency and incidence clauses'],
    rules: ['Packaging changed', 'Payment terms changed', 'Currency mismatch', 'Incoterms changed'] },
];

const Badge = ({ p }: { p: Industry['priority'] }) => p === 1
  ? <span className="lp-badge acc">Industry workspace</span>
  : p === 2 ? <span className="lp-badge">Templates available · later sequencing</span>
  : p === 3 ? <span className="lp-badge">Templates available · later sequencing</span>
  : <span className="lp-badge">Working hypothesis · not yet validated</span>;

export default function Industries() {
  useEffect(() => { document.title = 'Industries — RevCheck'; }, []);
  return (
    <div>
      <section className="lp-wrap" style={{ paddingTop: 72, paddingBottom: 56 }}>
        <Reveal>
          <p className="lp-kicker">Industries</p>
          <h1 style={{ fontSize: 'clamp(36px,5vw,64px)' }}>Built for made-to-order manufacturers and the documents their customers send</h1>
          <p className="lp-lead">Every order starts from a quotation, so there is always a baseline to compare against. What differs is which document changes most often — and costs most when it is missed.</p>
        </Reveal>
        <div className="lp-callout">
          <b>One workflow, five starting points.</b> Choose an industry during setup to adapt order fields, reports and default price checks. Your saved rules take priority.
        </div>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 24, paddingBottom: 64 }} aria-label="Industries">
        <div className="lp-cells" style={{ '--n': 2 } as React.CSSProperties}>
          {INDUSTRIES.map((ind, i) => (
            <div key={ind.name}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <span className="lp-num">{i + 1}</span>
                <Badge p={ind.priority} />
              </div>
              <h3 style={{ fontSize: 24 }}>{ind.name}</h3>
              <p className="lp-mut" style={{ fontSize: 14, marginTop: 4 }}>{ind.products}</p>
              <p className="lp-kicker mut" style={{ marginTop: 22 }}>Typical document set</p>
              <p style={{ fontSize: 14.5, marginTop: 6 }}>{ind.docs}</p>
              <p className="lp-kicker mut" style={{ marginTop: 22 }}>What changes most</p>
              <ul className="lp-checks" style={{ marginTop: 8, marginBottom: 0 }}>
                {ind.changes.map((c) => <li key={c}><Check size={15} /><span>{c}</span></li>)}
              </ul>
              <p className="lp-kicker mut" style={{ marginTop: 22 }}>Rule templates that apply</p>
              <div className="lp-chips" style={{ marginTop: 6 }}>{ind.rules.map((r) => <span key={r}>{r}</span>)}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-wrap lp-sec" style={{ paddingTop: 24 }} aria-labelledby="how-h">
        <Reveal>
          <p className="lp-kicker mut">Rule templates</p>
          <h2 id="how-h" style={{ fontSize: 'clamp(28px,3.4vw,44px)' }}>Your industry sets the starting tolerances; you stay in control</h2>
        </Reveal>
        <div className="lp-cells" style={{ '--n': 3 } as React.CSSProperties}>
          {[
            ['Apply the template', 'One action creates the default rules for your organisation, with thresholds adjusted for the industry you choose.'],
            ['Adjust tolerances and severities', 'Change the price tolerance, delivery threshold or severity of any rule, or switch rules off entirely.'],
            ['Route findings to roles', 'Each rule names the approver role and department that should see the finding, from sales and finance to quality and production.'],
          ].map(([t, d], i) => (
            <div key={t}><span className="lp-num">{i + 1}</span><h3 style={{ fontSize: 19 }}>{t}</h3><p className="lp-mut" style={{ fontSize: 14.5 }}>{d}</p></div>
          ))}
        </div>
        <p className="lp-help" style={{ marginTop: 20 }}>The twenty default rules are listed under <Link to="/features#verification-engine" style={{ color: 'var(--acc)', textDecoration: 'underline' }}>Verification engine</Link>. Customer-specific business rules are a Professional-plan feature.</p>
      </section>

      <section className="lp-cta">
        <Reveal>
          <div className="lp-wrap">
            <h2>Test the rules on one of your own orders</h2>
            <p style={{ marginTop: 16, fontSize: 19 }}>Upload a quotation and the purchase order your customer actually sent. The first findings take minutes.</p>
            <Link to="/register" className="lp-btn">{import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Start free'} <ArrowRight size={16} /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
