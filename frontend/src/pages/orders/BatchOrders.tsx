import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';
import {api} from '../../api/client';
import {Button} from '../../components/ui';
import {columns,convertRows,Mapping,readRows} from '../../components/LineImport';

type Draft={number:string;lines:ReturnType<typeof convertRows>;currency:string;customerId:string};
export default function BatchOrders({customerId,name,currency}:{customerId:string;name:string;currency:string}) {
  const [drafts,set]=useState<Draft[]>([]);
  const [error,fail]=useState('');
  const [busy,working]=useState(false);
  const [team,share]=useState(false);
  const [saved,done]=useState<{number:string;id:string}[]>([]);
  const cache=useQueryClient();
  async function prepare(files:File[]) {
    set([]);fail('');done([]);working(true);
    try {
      if(!files.length || files.length>20 || files.reduce((s,f)=>s+f.size,0)>2000000)
        throw Error('Choose 1–20 CSV files, up to 2 MB total.');
      const mapping:Mapping=team ? (await api.get<Mapping>('/workspace-defaults/columns/order')).data :
        Object.fromEntries(columns.map(c=>[c,c]));
      const drafts:Draft[]=[];
      for(const f of files) {
        const table=readRows(new TextDecoder('utf8',{fatal:true}).decode(await f.arrayBuffer()));
        const header=table[0], index=header.indexOf('orderNumber');
        const number=table[1][index];
        if(!number || number.length>40 || !header.includes('currency') || table.slice(1).some(row=>row[index]!==number)
          || drafts.some(d=>d.number.toUpperCase()===number.toUpperCase())) throw Error(f.name+' needs a unique orderNumber and currency on every line.');
        if(team && Object.values(mapping).some(v=>v && !header.includes(v))) throw Error(f.name+' does not match the team mapping.');
        const lines=convertRows(table,mapping,currency);
        if(lines.some(l=>l.unitCost)) throw Error('Use the single order editor for costing.');
        drafts.push({customerId,currency,number,lines});
      }
      if(drafts.reduce((n,d)=>n+d.lines.length,0)>500) throw Error('Maximum 500 lines per batch.');
      set(drafts);
    } catch(e) {fail((e as Error).message);}
    finally {working(false);}
  }
  async function submit() {
    working(true);fail('');
    try {
      const result=await api.post<{number:string;id:string}[]>('/orders/batch',drafts);
      done(result.data);set([]);
      void cache.invalidateQueries();
    } catch(e) {fail((e as Error).message+' Check Purchase Orders before retrying.');}
    finally {working(false);}
  }
  return <details className="m-3 min-w-0 space-y-3 rounded-lg border border-white/10 p-3 text-sm">
    <summary className="cursor-pointer font-medium">Import separate purchase orders</summary>
    <p>For {name} only · {currency}. One new PO per CSV. Only the customer and currency carry over from this form. No linked quote, header discount or tax. Review terms before verification. Each order uses your plan allowance.</p>
    <p className="break-words">Required headers · orderNumber,currency,description,quantity,unit,unitPrice. Optional partNumber, drawingRevision, materialGrade and discountPct. Extra fields are ignored. Up to 20 files, 200 lines each and 500 total.</p>
    <label className="block"><input type="checkbox" disabled={busy} checked={team} onChange={e=>{share(e.target.checked);set([]);}}/> Use team mapping for line fields</label>
    <input type="file" aria-label="Separate purchase orders" multiple accept=".csv" disabled={busy} className="w-full"
      onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';if(files.length) void prepare(files);}}/>
    {error && <p role="alert">{error}</p>}
    {drafts.length>0 && <>
      <div className="max-h-56 overflow-auto">{drafts.map(d=><div className="break-words" key={d.number}><strong>{d.number}</strong>
        {d.lines.map((l,i)=><p key={i}>{l.partNumber} {l.description} · {l.quantity} {l.unit} × {l.unitPrice} · {l.discountPct}% discount</p>)}</div>)}</div>
      <Button type="button" disabled={busy} loading={busy} onClick={()=>void submit()}>Create {drafts.length} separate orders</Button>
    </>}
    {saved.length>0 && <div role="status">Created {saved.length} orders. {saved.map(s=><Link className="mr-2 underline" key={s.id} to={'/orders/'+s.id}>{s.number}</Link>)} This single-order draft remains unsaved.</div>}
  </details>;
}
