import { useEffect, useState } from 'react';
import { FileText, ShoppingCart, GitBranch, ScanLine, Calculator, CircleAlert, ClipboardCheck, Receipt, Wallet, Pause, Play, ChevronLeft, ChevronRight } from 'lucide-react';

const stages = [
  [FileText,'Quotation','QT-0042','Quoted','500 units at ₹150','Agreed value ₹75,000'],
  [ShoppingCart,'Order','PO-6107','Received','500 units at ₹135','Order value ₹67,500'],
  [GitBranch,'Revision','Drawing R1','New','New finish requested','Check the cost before production'],
  [ScanLine,'Comparison','Unit price','Flagged','₹150 quoted → ₹135 ordered','Difference ₹15 per unit'],
  [Calculator,'Exposure','500 units','Review','₹15 × 500 units','₹7,500 at risk'],
  [CircleAlert,'Extra work','New finish','Costed','Additional finishing work','Proposed charge ₹12,000'],
  [ClipboardCheck,'Approval','CR-0031','Approved','Customer confirms ₹150 per unit','Extra work approved for ₹12,000'],
  [Receipt,'Invoice','INV-0038','Matched','₹75,000 + ₹12,000','₹87,000 before tax'],
  [Wallet,'Collection','Finance','Pending','Invoice sent to customer','Awaiting payment of ₹87,000'],
] as const;

// A machined flange moves from drawing to inspection to completed part.
function Workpiece({ step }: { step: number }) {
  const machined = step >= 5;
  return <svg viewBox="0 0 300 142" className="workpiece" aria-hidden="true">
    <defs>
      <linearGradient id="metal"><stop stopColor="#52458c"/><stop offset=".4" stopColor="#c3abff"/><stop offset=".7" stopColor="#7060bc"/><stop offset="1" stopColor="#30285e"/></linearGradient>
      <pattern id="datum" width="40" height="20" patternUnits="userSpaceOnUse"><path d="M0 10 20 0 40 10 20 20Z" stroke="#afa2ff" strokeOpacity=".18" fill="none"/></pattern>
    </defs>
    <path fill="url(#datum)" d="M0 70 150 0 300 70 150 142Z"/>
    <path d="M25 70H275M150 4V138" stroke="#8874d8" strokeDasharray="4 5"/>
    <g key={machined ? 'finish' : 'blank'} className="part-lift">
      <path d="M70 64v17a80 39 0 0 0 160 0V64" fill="url(#metal)"/>
      <ellipse cx="150" cy="64" rx="80" ry="39" fill={machined ? '#a0ead8' : '#b9acff'} stroke="#f5f0ff"/>
      <g transform="translate(150 64) scale(1 .49)" fill="#23194b">
        {Array.from({length:8}, (_,i) => <circle key={i} transform={'rotate(' + 45*i + ')'} cx="62" r="6" stroke="white" strokeWidth="2"/>)}
        <circle r="45" fill="none" stroke="#52458c"/>
      </g>
      <path d="M111 43v20a39 19 0 0 0 78 0V43" fill="url(#metal)"/>
      <ellipse cx="150" cy="43" rx="39" ry="19" fill="#dad3ff" stroke="white"/>
      <ellipse cx="150" cy="43" rx="23" ry="11" fill="#21194b"/>
    </g>
    {step >= 2 && step <= 5 && <path className="inspection" d="M47 69H253" stroke="#fff" strokeWidth="2"/>}
  </svg>;
}

export function HomeWorkflow() {
  const [step, setStep] = useState(3);
  const [play, setPlay] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (!play) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setStep(i => (i + 1) % stages.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [play]);
  const select = (i:number) => { setPlay(false); setStep((i + stages.length) % stages.length); };
  const [,name,ref,status,detail,total] = stages[step];
  return <section className="rc-flow" data-playing={play} aria-label="Interactive sample order">
    <div className="rc-crumb"><GitBranch size={15}/> Sample order · Machined flanges <ChevronRight size={13}/> PO-6107</div>
    <div className="rc-diagram">
      <svg className="order-track" viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 50H250V150H50V250H250"/>
        <path pathLength="8" strokeDasharray={step + ' 9'} d="M50 50H250V150H50V250H250"/>
      </svg>
      {stages.map(([Icon,label,id,state],i) => <button type="button" key={label} aria-label={(i+1) + ". " + label + ", " + id + ", " + state} aria-pressed={step===i} onClick={()=>select(i)}>
        <span className="station"><Icon size={18}/>{i+1}</span><span>{label}<small>{id}</small></span><em>{state}</em>
      </button>)}
    </div>
    <div className="rc-log">
      <div><span>{name}</span><span>{status}</span></div>
      <Workpiece step={step}/>
      <article key={step} aria-live={play ? 'off' : 'polite'}>
        <p>› {ref}</p><p>{detail}</p><strong>{total}</strong>
      </article>
      <nav aria-label="Example controls">
        <button aria-label={play?'Pause example':'Play example'} onClick={()=>setPlay(!play)}>{play?<Pause size={14}/>:<Play size={14}/>}</button>
        <span>{stages.map((s,i)=><i key={s[1]} className={i===step?'current':''}/>)}</span>
        <button aria-label="Previous step" onClick={()=>select(step-1)}><ChevronLeft size={16}/></button>
        <button aria-label="Next step" onClick={()=>select(step+1)}><ChevronRight size={16}/></button>
      </nav>
    </div>
  </section>;
}
