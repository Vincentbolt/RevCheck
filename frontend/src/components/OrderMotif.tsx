import { FileText, ScanLine, Truck, PackageCheck, Ruler, FileSpreadsheet, ClipboardCheck, Boxes, Factory, Receipt, Mail, FileSearch, Settings2, GitCompare, ShieldCheck, Wallet, Workflow, Stamp } from 'lucide-react';

const icons = [FileText, ScanLine, Truck, PackageCheck, Ruler, FileSpreadsheet, ClipboardCheck, Boxes, Factory, Receipt, Mail, FileSearch, Settings2, GitCompare, ShieldCheck, Wallet, Workflow, Stamp];
const positions = [[6,10],[18,26],[37,20],[50,10],[63,20],[82,26],[94,10],[6,48],[94,48],[18,66],[82,66],[6,84],[94,84],[37,87],[63,87],[18,94],[82,94]];

export function OrderMotif({ orbit = false }: { orbit?: boolean }) {
  if (orbit) return <div className="order-orbit" aria-hidden="true">{positions.map(([x,y],i) => {
    const Icon = icons[i];
    return <span key={i} style={{left:x+'%',top:y+'%',animationDelay:-i*1.3+'s'}}><Icon /></span>;
  })}</div>;
  return <div className="order-stream" aria-hidden="true">{[0,1].map(row =>
    <div key={row}>{[...icons,...icons].map((_,i) => {
      const Icon = icons[(i+row*7)%icons.length];
      return <span key={i}><Icon/></span>;
    })}</div>
  )}</div>;
}
