import { api } from '../api/client';
import { useAuth } from '../stores/auth';
import { useState } from 'react';
import { Button, Field, Select } from './ui';

export const columns = ['description','quantity','unit','unitPrice','discountPct','partNumber','customerPartNumber',
  'materialGrade','drawingNumber','drawingRevision','tolerances','finish','unitCost'] as const;
type Column = typeof columns[number];
type Line = Record<Column,string>;
export type Mapping = Partial<Record<Column,string>>;
const required = columns.slice(0,4);
const normal = (s:string) => s.toLowerCase().replace(/[ _-]/g,'');

// One document per file. Keep decimals as text until the editor validates the draft.
export function readRows(text:string) {
  const table:string[][]=[];
  let row:string[]=[], cell='', quoted=false, closed=false;
  const input=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
  for(let i=0;i<input.length;i++) {
    const c=input[i];
    if(quoted) {
      if(c!=='"') cell+=c;
      else if(input[i+1]==='"') {cell+='"'; i++;}
      else {quoted=false;closed=true;}
    } else if(c===',' || c==='\n') {
      row.push(cell.trim()); cell='';closed=false;
      if(row.length>60) throw Error('Use at most 60 columns.');
      if(c==='\n') {
        if(row.length>1 || row[0]) table.push(row);
        row=[];
        if(table.length>201) throw Error('Import up to 200 lines at once.');
      }
    } else if(c==='"' && !cell && !closed) quoted=true;
    else if(closed || c==='"') throw Error('Invalid quoting in CSV.');
    else cell+=c;
  }
  if(quoted || table.length<2) throw Error('Include a header and at least one complete line.');
  const names=table[0].map(normal);
  if(names.some(n=>!n) || new Set(names).size!==names.length || table.some(r=>r.length!==names.length))
    throw Error('Use unique column names and the same number of cells in every row.');
  return table;
}

export function convertRows([header,...rows]:string[][], mapping:Mapping, currency:string) {
  const used=columns.map(k=>mapping[k]).filter(Boolean);
  if(new Set(used).size!==used.length) throw Error('Use each column only once.');
  if(required.some(k=>!mapping[k] || !header.includes(mapping[k]!))) throw Error('Map the four required fields.');
  const iso=header.findIndex(k=>normal(k)==='currency');
  return rows.map((row,i)=>{
    const line=Object.fromEntries(columns.map(k=>[k,row[header.indexOf(mapping[k] ?? '')] ?? ''])) as Line;
    if(iso>=0 && row[iso].toUpperCase()!==currency.toUpperCase()) throw Error('Row '+(i+2)+' must use '+currency+'.');
    if(!line.description || !line.unit || line.unit.length>20) throw Error('Check description and unit on row '+(i+2)+'.');
    line.discountPct ||= '0';
    for(const k of ['quantity','unitPrice','discountPct','unitCost'] as const) {
      if(k==='unitCost' && !line[k]) continue;
      if(!/^\d{1,12}(\.\d{1,4})?$/.test(line[k]) || (k==='quantity' && +line[k]<=0)
        || (k==='discountPct' && (+line[k]>100 || (line[k].split('.')[1]?.length ?? 0)>2)))
        throw Error('Check '+k+' on row '+(i+2)+'. Use plain decimals.');
    }
    return line;
  });
}

export default function LineImport({scope,currency,onApply}:{scope:string;currency:string;onApply:(rows:Line[])=>void}) {
  const [table,setTable]=useState<string[][]>([]);
  const [mapping,map]=useState<Mapping>({});
  const [error,setError]=useState('');
  const [remember,save]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,notify]=useState('');
  const key='rc.csv.'+scope;
  const {user}=useAuth();
  const admin=user?.permissions?.some(p=>p==='*'||p==='settings:write');
  const path='/workspace-defaults/columns/'+scope.split(':')[1];
  async function team(saveMapping:boolean) {
    setBusy(true);setError('');notify('');
    try {
      if(saveMapping) {
        await api.put(path,Object.fromEntries(Object.entries(mapping).filter(([,value])=>value)));
        notify('Shared these header names with your workspace.');
      } else {
        const {data}=await api.get<Mapping>(path);
        if(!Object.keys(data).length) throw Error('No shared mapping yet.');
        if(Object.values(data).some(v=>!v || !table[0].includes(v)))
          throw Error('Headers differ from the shared mapping. Check the columns manually.');
        map(data);notify('Shared mapping loaded. Review the lines below.');
      }
    } catch(e) {setError(e instanceof Error ? e.message : 'Could not access this mapping.');}
    finally {setBusy(false);}
  }
  async function load(file:File) {
    setTable([]);setError('');notify('');setBusy(true);
    try {
      if(file.size>500000) throw Error('Maximum size is 500 KB.');
      const data=readRows(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
      let saved:Mapping={};
      try { saved=JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { /* optional preference */ }
      const next:Mapping={};
      for(const k of columns) next[k]=data[0].find(n=>n===saved[k]) ?? data[0].find(n=>normal(n)===normal(k)) ?? '';
      setTable(data);map(next);
    } catch(e) { setError(e instanceof Error ? e.message : 'Check your CSV.'); }
    finally {setBusy(false);}
  }
  let preview:Line[]=[], issue='';
  if(table.length) {
    try { preview=convertRows(table,mapping,currency); }
    catch(e) { issue=(e as Error).message; }
  }
  return <details className="m-3 min-w-0 rounded-lg border border-white/10 p-3 text-sm">
    <summary className="cursor-pointer font-medium">Import line items from CSV</summary>
    <p className="my-2">One {currency} document per UTF-8 file. Use description, quantity, unit and unitPrice. Review up to 200 lines before saving.</p>
    <input className="w-full" aria-label="Import lines CSV" type="file" accept=".csv" disabled={busy}
      onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f) void load(f);}}/>
    {table.length>0 && <>
      <div className="my-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {columns.map(k=><Field key={k} label={k} required={required.includes(k)}><Select disabled={busy} aria-label={'Map '+k} value={mapping[k] ?? ''} onChange={e=>map({...mapping,[k]:e.target.value})}>
          <option value="">Select column</option>{table[0].map(n=><option key={n}>{n}</option>)}
        </Select></Field>)}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={busy} onClick={()=>void team(false)}>Load team mapping</Button>
        {admin && <Button type="button" variant="secondary" disabled={busy || !preview.length} onClick={()=>void team(true)}>Share column names with team</Button>}
      </div>
      <label><input type="checkbox" checked={remember} onChange={e=>save(e.target.checked)}/> Remember header mapping on this browser</label>
      {preview.length>0 && <div className="my-2">
        <p>{preview.length} valid lines · Unmapped columns will be ignored. Confirm all prices are in {currency}.</p>
        <ol className="my-2 max-h-44 overflow-auto break-words">{preview.map((l,i)=><li key={i}>{i+1}. {l.description} · {l.quantity} {l.unit} × {l.unitPrice} · {l.discountPct}% discount</li>)}</ol>
        <Button type="button" variant="secondary" disabled={busy} onClick={()=>{
          let message='Lines added to this draft. Review and save the document.';
          try { if(remember) localStorage.setItem(key,JSON.stringify(mapping)); } catch {message+=' Mapping could not be saved.';}
          onApply(preview);setTable([]);notify(message);
        }}>Add reviewed lines</Button>
      </div>}
    </>}
    {(error||issue) && <p role="alert" className="my-2 text-rose-400">{error||issue}</p>}
    {notice && <p role="status">{notice}</p>}
  </details>;
}
