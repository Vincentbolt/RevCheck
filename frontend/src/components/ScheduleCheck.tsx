import {useState} from 'react';
import {headers,Mode,compareSchedule} from '../lib/schedule';
import {readRows} from './LineImport';

export default function ScheduleCheck({industry}:{industry?:string}) {
  const mode:Mode=industry==='TEXTILE_EXPORTERS'?'matrix':industry==='AUTOMOTIVE_COMPONENTS'?'release':'bom';
  const [tables,set]=useState<Record<string,string[][]>>({});
  const [error,fail]=useState('');
  const [busy,working]=useState(false);
  async function load(label:string,file?:File) {
    set(prev=>({...prev,[label]:[]})); fail('');working(true);
    try {
      if(!file) return;
      if(file.size>500000) throw Error('Maximum 500 KB per CSV.');
      const rows=readRows(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
      compareSchedule(mode,rows,rows);
      set(prev=>({...prev,[label]:rows}));
    } catch(e) {fail(label+' · '+(e as Error).message);}
    finally {working(false);}
  }
  const diff=tables.Agreed?.length && tables.Received?.length ? compareSchedule(mode,tables.Agreed,tables.Received) : null;
  return <details className="card my-3 min-w-0 p-4 text-sm">
    <summary className="cursor-pointer font-medium">{mode==='release'?'Check cumulative releases':mode==='matrix'?'Compare garment size and colour matrices':'Compare bills of materials'}</summary>
    <p className="my-3">Compare two UTF-8 CSVs locally, up to 200 rows each. This check does not save or approve an order. Codes are case sensitive. Use the same units.</p>
    <p className="break-all">Headers · <code>{headers[mode].join(',')}</code></p>
    <p>{mode==='release'?'Use YYYY-MM-DD. Compare running totals through each date. Do not sum differences across dates.':mode==='matrix'?'Use one row per style, colour and size.':'Use one row per assembly, component, revision and unit. Compare quantities on the same production basis.'}</p>
    <div className="my-3 grid gap-3 sm:grid-cols-2">{['Agreed','Received'].map(label=>
      <label key={label}>{label} CSV<input className="block w-full" type="file" accept=".csv" disabled={busy} onChange={e=>void load(label,e.target.files?.[0])}/></label>)}</div>
    {error && <p role="alert">{error}</p>}
    {diff && <div className="max-h-64 overflow-auto">
      <p role="status">{diff.length} quantity differences</p>
      {diff.length>0 && <table className="w-full text-left"><thead><tr><th>Item</th><th>Agreed</th><th>Received</th><th>Change</th></tr></thead>
        <tbody>{diff.map(r=><tr key={r.key}><td>{r.label}</td><td>{r.expected}</td><td>{r.actual}</td><td>{r.difference}</td></tr>)}</tbody></table>}
    </div>}
  </details>;
}
