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
  const [csv, setCsv] = useState('');
  const [review, setReview] = useState<Review>();
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const action = useAction((confirm: boolean) => api.post<Review>('/invoices/tally',
    confirm ? { csv, confirmOrder: review?.orderId, reviewedGaps: review?.gaps } : { csv }),
    { invalidate: ['/invoices', 'invoices', '/recovery', 'recovery', 'dashboard', 'change-requests'],
      onError: e => { setReview(undefined); setError(errorMessage(e)); } });
  const bill = review?.invoice;
  const busy = reading || action.loading;
  async function load(file?: File) {
    setReview(undefined);
    setError('');
    setCsv('');
    if (!file) return;
    setReading(true);
    try {
      if (file.size > 500000) throw new Error('Choose a CSV under 500 KB.');
      setCsv(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Select a UTF-8 CSV file.');
    } finally { setReading(false); }
  }
  async function submit() {
    setError('');
    const result = await action.run(!!review);
    if (result?.invoiceId) navigate('/invoices/' + result.invoiceId);
    else setReview(result);
  }
  return <>
    <Button variant="secondary" onClick={() => setOpen(true)}>Import Tally CSV</Button>
    {open && <Modal open onClose={() => { if (!busy) { setOpen(false); void load(); } }}
      title="Import a Tally sales invoice" footer={<Button loading={busy} disabled={!csv || busy}
      onClick={submit}>{review ? 'Confirm and reconcile' : 'Preview invoice'}</Button>}>
      <div className="space-y-4 text-sm">
        <p>Map one exported voucher to the <a href="/tally-invoice.csv" download className="underline">CSV template</a>.
          Repeat invoice totals on each row. Enter the RevCheck customer code, order and revision.
          Use the PO line number (starting at 1) or the approved change number on each row.</p>
        <input aria-label="Tally invoice CSV" type="file" accept=".csv,text/csv" disabled={busy}
          className="max-w-full" onChange={e => void load(e.target.files?.[0])} />
        {error && <p role="alert" className="text-rose-400">{error}</p>}
        {review && bill && <>
          <strong>{review.customerName} · {bill.order} · {bill.revision}</strong>
          <p>{bill.number} · Issued {bill.date} · Due {bill.due}</p>
          <ul className="max-h-48 overflow-y-auto break-words">
            {bill.lines.map((line,i) => <li key={i}>{line.change || 'PO line ' + line.poLine} · {line.description} · {line.quantity} × {line.rate}</li>)}
          </ul>
          <p>Tax {fmtMoney(bill.tax,bill.currency)} · Total {fmtMoney(bill.total,bill.currency)}</p>
          <strong>Approved charges absent from this invoice ({review.gaps.length})</strong>
          {review.gaps.map(g => <p key={g.number}>{g.number} · {fmtMoney(g.amount,bill.currency)}</p>)}
          <p>Check the original voucher. Confirmation records these lines and flags missing charges for review. No amounts are added to the invoice.</p>
        </>}
      </div>
    </Modal>}
  </>;
}
