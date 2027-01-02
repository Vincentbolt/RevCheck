import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { Button, Input } from '../../components/ui';

interface Entry {
  id:string; responded_at?:string; approved:boolean; signer:string; response:string;
  expires_at:string; current_terms:boolean;
}

export default function ReviewLink({id}:{id:string}) {
  const path='/change-requests/'+id+'/review-link';
  const q=useQuery({queryKey:['buyer-review',id],queryFn:()=>api.get<Entry[]>(path),retry:false});
  const [url,setUrl]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function update(create:boolean) {
    setBusy(true);setError('');setUrl('');
    try {
      if(create) {
        const {data}=await api.post<{token:string}>(path);
        setUrl(window.location.origin+'/?buyer-review=1#'+data.token);
      } else await api.del(path);
      await q.refetch();
    } catch(e) {setError((e as Error).message);}
    finally {setBusy(false);}
  }
  const active=q.data?.data.some(e=>!e.responded_at && e.current_terms && Date.parse(e.expires_at)>Date.now());
  return <div className="w-full space-y-2 text-sm">
    <p>Share only with the intended buyer. Anyone with this link can view the title, buyer message and proposed price and respond once within 48 hours. Verify the sender separately before recording a decision.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" disabled={busy || q.isFetching} onClick={()=>void update(true)}>{active?'Replace buyer link':'Create buyer link'}</Button>
      {(url || active) && <Button variant="secondary" size="sm" disabled={busy} onClick={()=>void update(false)}>Revoke link</Button>}
      <Button variant="ghost" size="sm" onClick={()=>void q.refetch()}>Refresh replies</Button>
    </div>
    {url && <Input aria-label="Private buyer link" readOnly value={url} onFocus={e=>e.target.select()}/>}
    {(error || q.error) && <p role="alert">{error || q.error?.message}</p>}
    {q.data?.data.filter(e=>e.responded_at).map(e=><p key={e.id} className="break-words">
      {e.current_terms?'':'Previous terms · '}{e.approved?'Approved':'Declined'} by {e.signer} · {new Date(e.responded_at!).toLocaleString()} · {e.response} · Reference {e.id}
    </p>)}
  </div>;
}
