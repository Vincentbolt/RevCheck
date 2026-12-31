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
  return <section className="rc-flow" aria-label="Interactive sample order">
    <div className="rc-crumb"><GitBranch size={15}/> Sample order <ChevronRight size={13}/> PO-6107</div>
    <div className="rc-diagram">
      {stages.map(([Icon,label,id,state],i) => <button type="button" key={label} aria-pressed={step===i} onClick={()=>select(i)}>
        <Icon size={16}/><span>{label}<small>{id}</small></span><em>{state}</em>
      </button>)}
    </div>
    <div className="rc-log">
      <div><span>{name}</span><span>{status}</span></div>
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
