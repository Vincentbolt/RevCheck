import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { Button, Field, Input, Select } from '../../components/ui';
import { useAuth } from '../../stores/auth';

type Sizes = Record<string,{pieces:number;evidence:string}>;

export default function PackSettings({customer,parts}:{customer:string;parts:string[]}) {
  const {user}=useAuth();
  const admin=user?.permissions?.some(p=>p==='*'||p==='settings:write');
  const path='/workspace-defaults/packs/'+customer;
  const [open,setOpen]=useState(false);
  const [code,select]=useState('');
  const [pieces,setPieces]=useState('');
  const [evidence,setEvidence]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const q=useQuery({queryKey:['pack-sizes',user?.organizationId,customer],queryFn:()=>api.get<Sizes>(path),enabled:open});
  const sizes=q.data?.data ?? {};
  const codes=Array.from(new Set([...parts,...Object.keys(sizes)]));
  const part=codes.includes(code) ? code : '';
  const saved=Object.hasOwn(sizes,part) ? sizes[part] : null;
  async function update(remove:boolean) {
    setBusy(true);setError('');
    try {
      if(remove) await api.del(path+'?part='+encodeURIComponent(part));
      else await api.put(path,{part,pieces:Number(pieces),evidence});
      await q.refetch({throwOnError:true});
      setPieces('');setEvidence('');
    } catch(e) {setError(e instanceof Error ? e.message : 'Check the saved pack size before retrying.');}
    finally {setBusy(false);}
  }
  return <details className="m-3 rounded-lg border border-white/10 p-3 text-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Customer box sizes</summary>
    <p className="my-2">For future checks of quotations in boxes against orders in pieces. Use only a confirmed, fixed box size for this customer and part across all revisions. Changes apply immediately to the workspace.</p>
    {q.isError ? <p role="alert">Could not load box sizes. Reopen to retry.</p> : q.isLoading ? <p>Loading…</p> :
      <div className="space-y-3">
        <Field label="Part code"><Select aria-label="Box size part" disabled={busy} value={part} onChange={e=>{select(e.target.value);setPieces('');setEvidence('');setError('');}}>
          <option value="">Choose a part</option>{codes.map(c=><option key={c} value={c}>{c}</option>)}
        </Select></Field>
        {part && <p role="status" className="break-words">{saved ? saved.pieces+' pieces per box · '+saved.evidence : 'No confirmed box size.'}</p>}
        {part && admin && <>
          <Field label="Pieces per box"><Input type="text" inputMode="numeric" value={pieces} onChange={e=>setPieces(e.target.value)}/></Field>
          <Field label="Source reference"><Input maxLength={160} value={evidence} onChange={e=>setEvidence(e.target.value)}/></Field>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={busy || !evidence.trim() || !/^[1-9]\d{0,6}$/.test(pieces) || +pieces>1000000}
              onClick={()=>void update(false)}>Save box size</Button>
            {saved && <Button type="button" variant="secondary" disabled={busy} onClick={()=>{if(window.confirm('Remove the saved size for '+part+'?')) void update(true);}}>Remove size</Button>}
          </div>
        </>}
        {error && <p role="alert">{error}</p>}
      </div>}
  </details>;
}
