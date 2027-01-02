import { useEffect, useState } from 'react';
import { FileText, ShoppingCart, GitBranch, ScanLine, Calculator, CircleAlert, ClipboardCheck, Receipt, Wallet, Pause, Play, ChevronLeft, ChevronRight, Crosshair, Cog, CircuitBoard, Box, Shirt } from 'lucide-react';
import { useSectorExample } from './SectorExplorer';

const examples = [
  { label:'Engineering', icon:Crosshair, item:'Machined flanges', po:'6107', quote:'0042', revision:'Drawing R1',
    count:500, unit:'units', rate:150, offered:135, change:'New finish', extra:12000, accent:'#c3abff' },
  { label:'Automotive', icon:Cog, item:'Drive gears', po:'7218', quote:'0053', revision:'Gear spec B',
    count:500, unit:'gears', rate:420, offered:405, change:'Heat treatment', extra:18000, accent:'#83caff' },
  { label:'Electrical', icon:CircuitBoard, item:'Control panels', po:'8329', quote:'0064', revision:'Spec V2',
    count:20, unit:'panels', rate:8500, offered:8200, change:'Copper busbar', extra:14000, accent:'#72e0cd' },
  { label:'Packaging', icon:Box, item:'Printed cartons', po:'9430', quote:'0075', revision:'Artwork v4',
    count:5000, unit:'cartons', rate:18, offered:17, change:'New print plate', extra:3500, accent:'#ffc38a' },
  { label:'Apparel', icon:Shirt, item:'Cotton jerseys', po:'1541', quote:'0086', revision:'Tech pack V2',
    count:800, unit:'jerseys', rate:260, offered:250, change:'220 GSM fabric', extra:16000, accent:'#f7aacf' },
];

const money = (value:number) => '₹'+value.toLocaleString('en-IN');
function orderStages({po,quote,count,unit,rate,offered,revision,change,extra}:typeof examples[number]) {
  const quantity=count.toLocaleString('en-IN')+' '+unit;
  const gap=rate-offered;
  const invoice=money(count*rate+extra);
  return [
    [FileText,'Quotation','QT-'+quote,'Quoted',quantity+' at '+money(rate),'Agreed value '+money(count*rate)],
    [ShoppingCart,'Order','PO-'+po,'Received',quantity+' at '+money(offered),'Order value '+money(count*offered)],
    [GitBranch,'Revision',revision,'New',change+' requested','Check the cost before production'],
    [ScanLine,'Comparison','Unit price','Flagged',money(rate)+' quoted → '+money(offered)+' ordered','Difference '+money(gap)+' per unit'],
    [Calculator,'Exposure',quantity,'Review',money(gap)+' × '+quantity,money(gap*count)+' at risk'],
    [CircleAlert,'Extra work',change,'Costed',change+' · added scope','Proposed charge '+money(extra)],
    [ClipboardCheck,'Approval','CR-'+String(+quote-11).padStart(4,'0'),'Approved','Buyer confirms '+money(rate)+' per unit','Extra work approved for '+money(extra)],
    [Receipt,'Invoice','INV-'+String(+quote-4).padStart(4,'0'),'Matched',money(count*rate)+' + '+money(extra),invoice+' before tax'],
    [Wallet,'Collection','Finance','Pending','Invoice sent to customer','Awaiting payment of '+invoice],
  ] as const;
}

// Product silhouettes share the original drawing grid and animated inspection pass.
function SectorPart({index,accent}:{index:number;accent:string}) {
  if(index===1) return <g transform="translate(150 64) scale(1 .65)" stroke="#d6eeff">
    {[21,0].map(y=><g key={y} transform={'translate(0 '+y+')'} fill={y?'#355385':accent}>
      <path d={Array.from({length:56},(_,i)=>{
        const angle=2*Math.PI*i/56, r=i%4<2?79:64;
        return (i?'L':'M')+r*Math.cos(angle)+' '+r*Math.sin(angle);
      }).join(' ')+'Z'}/>
    </g>)}
    <circle r="48" fill="#344576"/><circle r="34" fill="url(#metal)"/>
    <ellipse cy="-10" rx="34" ry="34" fill={accent}/><circle cy="-10" r="17" fill="#16203b"/>
  </g>;
  if(index===2) return <g stroke="#a1f8e5" strokeLinejoin="round">
    <path fill="#327575" d="M93 24l20-10h102v99l-20 10H93Z"/>
    <path fill={accent} d="M93 24l20-10h102l-20 10Z"/>
    <path fill="#1d414d" d="M93 24h102v99H93Z"/>
    <path fill="#101727" d="M106 35h76v23h-76Z"/>
    <path d="M113 47h9l4-6 5 12 4-6h11" fill="none"/><circle cx="171" cy="46" r="4" fill={accent}/>
    {[108,136,164].map(x=><g key={x} transform={'translate('+x+' 72)'}>
      <path d="M9-14V42" stroke="#f7b871" strokeWidth="3"/><rect width="18" height="28" rx="2" fill={accent}/>
      <path d="M4 6h10v10H4Z" fill="#163746" stroke="none"/>
    </g>)}
  </g>;
  if(index===3) return <g stroke="#ffe7ca" strokeLinejoin="round">
    <path d="M79 46l71-35 71 35v56l-71 33-71-33Z" fill="#a55c39"/>
    <path d="M79 46l71 34v55l-71-33Z" fill="#df9054"/>
    <path d="M79 46l71-35 71 35-71 34Z" fill={accent}/>
    <path d="M107 32l71 35v18l15-7V60l-71-35Z" fill="#ffebc5"/>
    <path d="M91 69l35 17v21L91 90Z" fill="white"/>
    <path d="M96 77l22 10m-22-5 14 7" stroke="#784c48" strokeWidth="2"/>
  </g>;
  return <g stroke="#ffe0f5" strokeLinejoin="round">
    <path d="M127 18q23 14 46 0l34 15 18 28-30 13-9-12v64h-72V62l-9 12-30-13 18-28Z" fill="#99447a"/>
    <path d="M127 18q23 38 46 0l18 8-5 36v64h-72V62l-5-36Z" fill={accent}/>
    <path d="M127 18q23 14 46 0-23 38-46 0Z" fill="#682c5b"/>
    <path d="M114 118h72M81 55l29 12m80 0 29-12" strokeDasharray="3 2"/>
    <path d="M155 55h20v18l-10 5-10-5Z" fill="#b35591"/>
  </g>;
}

function Workpiece({ step,index }: { step:number;index:number }) {
  const machined = step >= 5;
  return <svg viewBox="0 0 300 142" className="workpiece" aria-hidden="true">
    <defs>
      <linearGradient id="metal"><stop stopColor="#52458c"/><stop offset=".4" stopColor="#c3abff"/><stop offset=".7" stopColor="#7060bc"/><stop offset="1" stopColor="#30285e"/></linearGradient>
      <pattern id="datum" width="40" height="20" patternUnits="userSpaceOnUse"><path d="M0 10 20 0 40 10 20 20Z" stroke="#afa2ff" strokeOpacity=".18" fill="none"/></pattern>
    </defs>
    <path fill="url(#datum)" d="M0 70 150 0 300 70 150 142Z"/>
    <path d="M25 70H275M150 4V138" stroke="#8874d8" strokeDasharray="4 5"/>
    <g key={index+":"+(machined ? 'finish' : 'blank')} className="part-lift">
      {index ? <SectorPart index={index} accent={machined ? '#a0ead8' : examples[index].accent}/> : <>
      <path d="M70 64v17a80 39 0 0 0 160 0V64" fill="url(#metal)"/>
      <ellipse cx="150" cy="64" rx="80" ry="39" fill={machined ? '#a0ead8' : '#b9acff'} stroke="#f5f0ff"/>
      <g transform="translate(150 64) scale(1 .49)" fill="#23194b">
        {Array.from({length:8}, (_,i) => <circle key={i} transform={'rotate(' + 45*i + ')'} cx="62" r="6" stroke="white" strokeWidth="2"/>)}
        <circle r="45" fill="none" stroke="#52458c"/>
      </g>
      <path d="M111 43v20a39 19 0 0 0 78 0V43" fill="url(#metal)"/>
      <ellipse cx="150" cy="43" rx="39" ry="19" fill="#dad3ff" stroke="white"/>
      <ellipse cx="150" cy="43" rx="23" ry="11" fill="#21194b"/>
      </>}
    </g>
    {step >= 2 && step <= 5 && <path className="inspection" d="M47 69H253" stroke="#fff" strokeWidth="2"/>}
  </svg>;
}

export function HomeWorkflow() {
  const {index,select:chooseSector}=useSectorExample();
  const example=examples[index];
  const stages=orderStages(example);
  const [step, setStep] = useState(3);
  const [play, setPlay] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (!play) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setStep(i => (i + 1) % stages.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [play,index,stages.length]);
  const select = (i:number) => { setPlay(false); setStep((i + stages.length) % stages.length); };
  const [,name,ref,status,detail,total] = stages[step];
  return <section className="rc-flow" data-playing={play} aria-label="Interactive sample order">
    <div className="rc-flow-head">
      <div className="rc-crumb"><GitBranch size={15}/> Sample order · {example.item} <ChevronRight size={13}/> PO-{example.po}</div>
      <div className="rc-industries" role="group" aria-label="Sample order industry">
        {examples.map(({label,icon:Icon,accent},i)=><button type="button" key={label}
          aria-label={label+' sample order'} aria-pressed={index===i} onClick={()=>chooseSector(i)}>
          <Icon size={16} color={accent} aria-hidden="true"/>{label}
        </button>)}
      </div>
    </div>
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
      <Workpiece step={step} index={index}/>
      <article key={index+":"+step} aria-live={play ? 'off' : 'polite'}>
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
