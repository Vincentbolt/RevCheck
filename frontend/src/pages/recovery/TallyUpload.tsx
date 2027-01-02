import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../../api/client';
import { Modal, Button } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { fmtMoney } from '../../lib/format';

interface Review {
  orderId: string;
  customerName: string;
  invoiceId?: string;
  gaps: { number: string; amount: number }[];
  invoice: {
    number: string; date: string; due: string; order: string; revision: string;
    currency: string; tax: number; total: number;
    lines: { description: string; quantity: number; rate: number; poLine?: string; change?: string }[];
  };
}

export default function TallyUpload() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [reviews, setReviews] = useState<Review[]>();
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const action = useAction(async (confirm: boolean) => {
    const invoices = files.map((csv,i) => confirm ? {csv, confirmOrder:reviews?.[i].orderId, reviewedGaps:reviews?.[i].gaps} : {csv});
    if (invoices.length === 1) {
      const response = await api.post<Review>('/invoices/tally', invoices[0]);
      return {...response, data:[response.data]};
    }
    return api.post<Review[]>('/invoices/tally/batch',{invoices});
  }, {invalidate: ['/invoices','invoices','/recovery','recovery','dashboard','change-requests'],
    onError: e => {setReviews(undefined); setError(errorMessage(e));}});
  const busy = reading || action.loading;
  async function load(input?: FileList | null) {
    setReviews(undefined);
    setError('');
    setFiles([]);
    if (!input?.length) return;
    setReading(true);
    try {
      const batch = Array.from(input);
      if (batch.length > 20 || batch.reduce((total,f)=>total+f.size,0)>500000)
        throw new Error('Choose up to 20 files totalling 500 KB or less.');
      setFiles(await Promise.all(batch.map(async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Select UTF-8 CSV files.');
    } finally { setReading(false); }
  }
  async function submit() {
    setError('');
    const result = await action.run(!!reviews);
    if (result?.length === 1 && result[0].invoiceId) navigate('/invoices/' + result[0].invoiceId);
    else setReviews(result);
  }
  const complete = !!reviews?.length && reviews.every(r=>!!r.invoiceId);
  return <>
    <Button variant="secondary" onClick={() => setOpen(true)}>Import Tally CSV</Button>
    {open && <Modal open onClose={() => { if (!busy) { setOpen(false); void load(); } }}
      title="Import a Tally sales invoice" footer={complete ? null : <Button loading={busy} disabled={!files.length || busy}
      onClick={submit}>{reviews ? 'Confirm and reconcile' : 'Preview invoice'}</Button>}>
      <div className="space-y-4 text-sm">
        <p>Select up to 20 CSV files, each with one invoice for a different order. The whole batch must pass before anything is saved. Map each voucher to the <a href="/tally-invoice.csv" download className="underline">CSV template</a>.
          Repeat invoice totals on each row. Enter the RevCheck customer code, order and revision.
          Use the PO line number (starting at 1) or the approved change number on each row.</p>
        <input aria-label="Tally invoice CSV" type="file" multiple accept=".csv,text/csv" disabled={busy}
          className="max-w-full" onChange={e => void load(e.target.files)} />
        {error && <p role="alert" className="text-rose-400">{error}</p>}
        {complete && <p role="status">{reviews?.length} invoices recorded. Open an invoice to inspect the reconciliation.</p>}
        {reviews?.map(review => {
          const bill = review.invoice;
          return <article className="space-y-2 border-t border-white/15 pt-3" key={bill.number}>
          <strong>{review.customerName} · {bill.order} · {bill.revision}</strong>
          <p>{bill.number} · Issued {bill.date} · Due {bill.due}</p>
          <ul className="max-h-48 overflow-y-auto break-words">
            {bill.lines.map((line,i) => <li key={i}>{line.change || 'PO line ' + line.poLine} · {line.description} · {line.quantity} × {line.rate}</li>)}
          </ul>
          <p>Tax {fmtMoney(bill.tax,bill.currency)} · Total {fmtMoney(bill.total,bill.currency)}</p>
          <strong>Approved charges absent from this invoice ({review.gaps.length})</strong>
          {review.gaps.map(g => <p key={g.number}>{g.number} · {fmtMoney(g.amount,bill.currency)}</p>)}
          {review.invoiceId ? <Button onClick={()=>navigate('/invoices/'+review.invoiceId)}>Open {bill.number}</Button> : <p>Check the original voucher. Confirmation records these lines and flags missing charges for review. No amounts are added to the invoice.</p>}
        </article>;})}
      </div>
    </Modal>}
  </>;
}
