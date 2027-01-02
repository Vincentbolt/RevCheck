import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, Box, CircuitBoard, Cog, Crosshair, Shirt } from 'lucide-react';
import { profiles } from '../lib/industries';
import './SectorExplorer.css';

const samples = [
  { profile: profiles.PRECISION_MANUFACTURING, icon: Crosshair, color: '#beacff', item: 'Spindle housing',
    quote: 'Bore ±0.05 mm', order: 'Bore ±0.01 mm', action: 'Check the extra machining and inspection time before releasing the job.' },
  { profile: profiles.AUTOMOTIVE_COMPONENTS, icon: Cog, color: '#83caff', item: 'Drive gear',
    quote: '₹420 per gear', order: '₹405 per gear', action: 'On 500 gears, the price difference is ₹7,500. Request a corrected order before dispatch.' },
  { profile: profiles.ELECTRICAL_COMPONENTS, icon: CircuitBoard, color: '#72e0cd', item: 'Control panel',
    quote: 'Aluminium busbar', order: 'Copper busbar', action: 'Ask engineering to confirm the conductor change and recalculate material cost.' },
  { profile: profiles.PACKAGING_MANUFACTURERS, icon: Box, color: '#ffc38a', item: 'Printed carton',
    quote: 'Artwork v3', order: 'Artwork v4', action: 'Confirm the revised proof and agree any extra plate charges before printing.' },
  { profile: profiles.TEXTILE_EXPORTERS, icon: Shirt, color: '#f7aacf', item: 'Cotton jersey',
    quote: '180 GSM', order: '220 GSM', action: 'Review fabric consumption and confirm the revised rate before cutting.' },
];

// Draw the five products on the same dimensional grid, without external assets.
function Product({ index }: { index: number }) {
  return <svg viewBox="0 0 240 180" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
    <g opacity=".45" strokeWidth="1">
      <path d="M25 24h16m-8-8v16m166-8h16m-8-8v16M25 156h16m-8-8v16m166-8h16m-8-8v16"/>
      <path strokeDasharray="4 6" d="M12 90h216M120 5v170"/>
    </g>
    <g fill="currentColor" fillOpacity=".12">
      {index < 2 && <g transform={index ? 'translate(120,90)' : 'translate(120,90) scale(1,.66)'}>
        {!index && <><path d="M-74 -25v53a74 62 0 0 0 148 0v-53"/><ellipse cy="-25" rx="74" ry="62"/>
          <ellipse cy="-25" rx="38" ry="32"/><path d="M-34 -10q34-34 68 0M-52 19v51M52 19v51"/></>}
        {!!index && <g className="sx-wheel">
          <circle r="53"/><circle r="35"/><circle r="17"/>
          {Array.from({length:16},(_,i)=><path key={i} transform={'rotate('+i*22.5+')'} d="M-8 -52l2-13h12l2 13"/>)}
        </g>}
      </g>}
      {index===2 && <><path d="M69 28h102v124H69zM69 28l12-9h102v124l-12 9V28l12-9M81 41h78v27H81z"/>
        {[90,120,150].map(x=><path key={x} transform={'translate('+x+',0)'} d="M0 68v18m-9 0H9v25H-9zM0 111v23m-7 0H7M-4 54h8"/>)}</>}
      {index===3 && <path d="M52 57l68-34 68 34v68l-68 34-68-34zM52 57l68 34 68-34M120 91v68M80 43l68 34v26l15-8V70L95 36M65 113l28 14m-28-5 18 9"/>}
      {index===4 && <path d="M96 30q24 14 48 0l40 21 13 34-29 12-8-16v71H80V81l-8 16-29-12 13-34zM96 30q24 40 48 0M80 143h80M78 41l2 40m82-40-2 40M129 78h19v19l-10 5-9-5z"/>}
    </g>
    <path className="sx-scan" strokeWidth="2" d="M32 40h176"/>
  </svg>;
}

export function useSectorExample() {
  const [params, setParams] = useSearchParams();
  const keys = Object.keys(profiles);
  const index = Math.max(0, keys.indexOf(params.get('sector') ?? ''));
  const query = params.has('sector') ? '?sector=' + keys[index] : '';
  return { index, query, select: (i: number) => {
    const next = new URLSearchParams(params);
    next.set('sector', keys[i]);
    setParams(next, { replace: true, preventScrollReset: true });
  }};
}

const handoffs = [
  ['Quality', 'Confirm the bore tolerance', 'Cost inspection time', 'Check the inspection charge'],
  ['Sales', 'Confirm the part revision', 'Request the agreed rate', 'Check the corrected unit price'],
  ['Engineering', 'Verify the conductor grade', 'Price the substitution', 'Check the approved variation'],
  ['Prepress', 'Confirm the proof version', 'Agree the new plate fee', 'Check the one-time charge'],
  ['Merchandising', 'Review the tech pack', 'Reprice fabric consumption', 'Check the revised style rate'],
];

export function SectorExplorer() {
  const walkthrough = useLocation().pathname === '/demo';
  const {index, select} = useSectorExample();
  const [expanded, expand] = useState(false);
  const [owner, ...tasks] = handoffs[index];
  const sample = samples[index];
  return <section className="lp-wrap sx" id="sectors" aria-label="Industry examples">
    <div className="sx-options" role="group" aria-label="Choose an industry example">
      {samples.map(({profile,icon:Icon,color},i)=><button key={profile.name} type="button" aria-pressed={i===index}
        aria-controls="sector-example" onClick={()=>select(i)}>
        <Icon size={21} color={color}/>{profile.name}
      </button>)}
    </div>
    <div id="sector-example" aria-live="polite" aria-atomic="true">
      <div className="sx-example" key={index} style={{'--ink': sample.color} as React.CSSProperties}>
        <Product index={index}/>
        <div>
          <small>Order example · {sample.profile.name}</small>
          <h2>{sample.item}</h2>
          <dl><div><dt>Quotation</dt><dd>{sample.quote}</dd></div><div><dt>Purchase order</dt><dd>{sample.order}</dd></div></dl>
        </div>
        <div><small>What to review</small><p>{sample.action}</p>
          <Link to="/industries">Explore all industries <ArrowRight size={15}/></Link>
        </div>
      </div>
    </div>
    <button type="button" className="sx-toggle" aria-expanded={expanded} aria-controls="sx-desk" onClick={()=>expand(!expanded)}>
      {expanded ? 'Hide' : 'Preview'} the {sample.profile.name.toLowerCase()} review queue <span aria-hidden="true">{expanded ? '−' : '+'}</span>
    </button>
    <div id="sx-desk" hidden={!expanded}>
      <div className="sx-desk" key={index} aria-live="polite">
        <small>Illustrative workflow · {sample.item}</small>
        {tasks.map((task,i)=><div key={task}><span>0{i+1} · {[owner,'Commercial','Finance'][i]}</span><strong>{task}</strong></div>)}
        <Link to={(walkthrough ? '/register' : '/demo')+'?sector='+Object.keys(profiles)[index]}>{walkthrough ? (import.meta.env.VITE_PRIVATE_DEMO === 'true' ? 'Access options' : 'Start 15-day free trial') : 'Explore this order'} →</Link>
      </div>
    </div>
  </section>;
}
