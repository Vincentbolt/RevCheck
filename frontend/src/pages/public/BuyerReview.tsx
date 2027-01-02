import {useEffect,useState} from 'react';
import {api} from '../../api/client';
import {Button,Input,Textarea} from '../../components/ui';
import {fmtMoney} from '../../lib/format';

interface Terms {number:string;title:string;proposed_price:number;currency:string;customer_message?:string;expires_at:string}

export default function BuyerReview() {
  const [token]=useState(()=>window.location.hash.slice(1));
  const [terms,setTerms]=useState<Terms>();
  const [signer,name]=useState('');
  const [response,note]=useState('');
  const [decision,choose]=useState('');
  const [done,finish]=useState(false);
  const [busy,working]=useState(false);
  const [error,fail]=useState('');
  useEffect(()=>{
    api.post<Terms>('/buyer-review/view',{token}).then(r=>setTerms(r.data))
      .catch(()=>fail('Review unavailable. Check the connection or request a fresh link from your supplier.'));
  },[token]);
  async function submit() {
    working(true);fail('');
    try {
      await api.post('/buyer-review/respond',{token,approved:decision==='yes',signer,response});
      finish(true);
    } catch {fail('Could not confirm receipt. Check with the supplier before retrying.');}
    finally {working(false);}
  }
  return <main className="mx-auto max-w-lg space-y-5 break-words px-5 py-12">
    <h1 className="text-2xl font-semibold">RevCheck · Change review</h1>
    {done ? <p role="status">Response recorded for {terms?.number}. Your supplier will verify it before proceeding.</p> :
      terms ? <>
        <h2>{terms.number} · {terms.title}</h2><p>{terms.customer_message}</p>
        <p>Proposed price · <strong>{fmtMoney(terms.proposed_price,terms.currency)}</strong></p>
        <p>One response only. Expires {new Date(terms.expires_at).toLocaleString()}. Confirm the request with your supplier if unsure.</p>
        <label className="block">Your name and company<Input maxLength={100} value={signer} onChange={e=>name(e.target.value)}/></label>
        <label className="block">Reference or comment<Textarea maxLength={400} value={response} onChange={e=>note(e.target.value)}/></label>
        <label className="block">Decision<select className="input" value={decision} onChange={e=>choose(e.target.value)}>
          <option value="">Select a decision</option><option value="yes">Approve this change</option><option value="no">Decline this change</option>
        </select></label>
        <Button disabled={!decision || !signer.trim() || !response.trim() || busy} loading={busy} onClick={()=>void submit()}>Submit response</Button>
      </> : !error && <p>Loading request…</p>}
    {error && <p role="alert">{error}</p>}
  </main>;
}
