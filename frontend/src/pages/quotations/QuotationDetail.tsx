import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, CheckCircle2, Download, FilePenLine, Pencil, Send, X, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import { useAction } from '../../hooks/useAction';
import { useAuth, can } from '../../stores/auth';
import {
  Badge, Button, ConfirmDialog, Crumb, ErrorState, KeyValue, LoadingBlock, PageHeader, ProgressBar, SectionCard, StatusBadge, Tab, Tabs,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtDateTime, fmtDate, fmtMoney, fmtNum, fmtPct, humanize } from '../../lib/format';
import type { Customer } from '../customers/CustomerDetail';

// ─── Response shapes (QuotationService.Detail, verified against GET /quotations/*) ──
export interface Quotation {
  id: string; customerId: string; number: string; status: string; currency: string; currentVersion: number; targetMarginPct?: number | null; createdAt: string;
}
export interface QuotationVersion {
  id: string; quotationId: string; version: number; status: string; currency: string;
  subtotal: number; discountPct: number; discountAmount: number; taxPct: number; taxAmount: number; shippingCharge: number; toolingCharge: number;
  packagingCharge: number; total: number; estimatedCost: number; validUntil?: string; paymentTermsDays?: number | null; deliveryDays?: number | null;
  deliveryLocation?: string; incoterms?: string; freightResponsibility?: string; packagingInstructions?: string; termsText?: string; revisionNote?: string;
  createdAt: string; approvedAt?: string; sentAt?: string; decidedAt?: string;
}
export interface QuotationLine {
  id: string; quotationVersionId: string; productId?: string | null; sortOrder: number; description: string; partNumber?: string; customerPartNumber?: string;
  materialGrade?: string; drawingNumber?: string; drawingRevision?: string; tolerances?: string; finish?: string; processNotes?: string;
  quantity: number; unit: string; unitPrice: number; discountPct: number; unitCost: number; lineTotal: number; estimatedCost: number;
}
export interface QuotationDetail {
  quotation: Quotation; customer: Customer | null; versions: QuotationVersion[]; current: QuotationVersion; lines: QuotationLine[];
  approvalHistory: Array<{ flowId: string; status: string; createdAt?: string; completedAt?: string }>;
}

const ADDRESS_KEYS = ['line1', 'line2', 'city', 'state', 'postalCode', 'country'] as const;
type ConfirmKind = 'submit' | 'send' | 'accept' | 'reject' | 'cancel';

function TotalRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${muted ? 'text-slate-500' : 'text-slate-300'}`}>
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}

export default function QuotationDetail() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const writable = can(user?.permissions, 'quotations:write');
  const [pickedVersion, setPickedVersion] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);

  const q = useQuery({ queryKey: ['quotations', id], queryFn: () => api.get<QuotationDetail>(`/quotations/${id}`) });
  const d = q.data?.data;
  const currentVersion = d?.current.version ?? 0;
  const version = pickedVersion ?? currentVersion;
  const older = useQuery({
    queryKey: ['quotations', id, 'versions', version],
    queryFn: () => api.get<QuotationDetail>(`/quotations/${id}/versions/${version}`),
    enabled: Boolean(d) && version !== currentVersion,
  });
  const view = version === currentVersion ? d : older.data?.data;

  const opts = { invalidate: ['quotations'] };
  const submit = useAction<undefined, QuotationDetail>(async () => api.post<QuotationDetail>(`/quotations/${id}/submit`), {
    ...opts, success: (r) => (r.current.status === 'PENDING_APPROVAL' ? 'Quotation submitted for approval' : 'Quotation submitted — no approval rule applied, so it is approved'),
  });
  const send = useAction<undefined, QuotationDetail>(async () => api.post<QuotationDetail>(`/quotations/${id}/send`), { ...opts, success: 'Quotation marked as sent to the customer' });
  const decide = useAction((accepted: boolean) => api.post<QuotationDetail>(`/quotations/${id}/decide`, { accepted }), { ...opts, success: (r) => (r.quotation.status === 'CUSTOMER_ACCEPTED' ? 'Customer acceptance recorded' : 'Customer rejection recorded') });
  const cancel = useAction<undefined, QuotationDetail>(async () => api.post<QuotationDetail>(`/quotations/${id}/cancel`), { ...opts, success: 'Quotation cancelled' });
  const download = useAction<undefined, boolean>(async () => {
    await api.download(`/quotations/${id}/pdf`, `${d?.quotation.number ?? 'quotation'}.pdf`);
    return { data: true };
  }, { success: 'Quotation PDF downloaded' });

  if (q.error) {
    return (
      <div>
        <PageHeader title="Quotation" />
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
        <Link to="/quotations" className="mt-4 inline-block text-[12.5px] font-medium text-brand-300 hover:text-brand-200">Back to quotations</Link>
      </div>
    );
  }
  if (!d || !view) return <div><PageHeader title="Quotation" /><LoadingBlock label="Loading quotation…" /></div>;

  const { quotation, customer, versions } = d;
  const cur = d.current;
  const v = view.current;
  const lines = view.lines;
  const money = (n: number) => fmtMoney(n, v.currency);
  const isCurrent = v.version === cur.version;
  const marginPct = v.total > 0 ? ((v.total - v.estimatedCost) / v.total) * 100 : 0;
  const target = quotation.targetMarginPct ?? null;
  const onTarget = target == null || marginPct >= target;
  const address = customer?.billingAddress;

  const columns: Array<Column<QuotationLine>> = [
    { key: 'sortOrder', header: '#', render: (l) => <span className="font-mono text-[12px] text-slate-500">{l.sortOrder + 1}</span> },
    {
      key: 'description', header: 'Item', className: 'min-w-[240px] max-w-[360px]',
      render: (l) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-100">{l.description}</p>
          <p className="truncate font-mono text-[11.5px] text-slate-500">{[l.partNumber, l.customerPartNumber ? `customer ref ${l.customerPartNumber}` : ''].filter(Boolean).join(' · ') || '—'}</p>
          {l.processNotes && <p className="truncate text-[11.5px] text-slate-500">{l.processNotes}</p>}
        </div>
      ),
    },
    {
      key: 'drawingNumber', header: 'Specification', className: 'min-w-[200px] max-w-[300px]',
      render: (l) => {
        const specs = [l.materialGrade, l.drawingNumber ? `${l.drawingNumber}${l.drawingRevision ? ` · ${l.drawingRevision}` : ''}` : '', l.tolerances, l.finish].filter(Boolean);
        return specs.length ? <div className="min-w-0">{specs.map((s) => <p key={s} className="truncate text-[12px] text-slate-400">{s}</p>)}</div> : '—';
      },
    },
    { key: 'quantity', header: 'Qty', align: 'right', render: (l) => <span className="tabular">{fmtNum(l.quantity, 4)} {l.unit}</span> },
    { key: 'unitPrice', header: 'Unit price', align: 'right', render: (l) => <span className="tabular">{money(l.unitPrice)}</span> },
    { key: 'discountPct', header: 'Disc.', align: 'right', render: (l) => <span className="tabular">{Number(l.discountPct) ? fmtPct(l.discountPct, 1) : '—'}</span> },
    { key: 'lineTotal', header: 'Line total', align: 'right', render: (l) => <span className="tabular font-semibold text-slate-100">{money(l.lineTotal)}</span> },
  ];

  const confirms: Record<ConfirmKind, { title: string; message: string; label: string; tone: 'danger' | 'primary'; run: () => void }> = {
    submit: { title: 'Submit quotation', message: `Submit ${quotation.number} version ${v.version}? If an approval rule matches it goes to an approver; otherwise it is approved immediately.`, label: 'Submit', tone: 'primary', run: () => { void submit.run(undefined).then((r) => { if (r) setConfirm(null); }); } },
    send: { title: 'Mark as sent', message: `Confirm that ${quotation.number} (${money(v.total)}) was sent to ${customer?.name ?? 'the customer'}? The customer's decision can then be recorded.`, label: 'Mark as sent', tone: 'primary', run: () => { void send.run(undefined).then((r) => { if (r) setConfirm(null); }); } },
    accept: { title: 'Customer accepted', message: `Record that ${customer?.name ?? 'the customer'} accepted ${quotation.number} version ${v.version}?`, label: 'Record acceptance', tone: 'primary', run: () => { void decide.run(true).then((r) => { if (r) setConfirm(null); }); } },
    reject: { title: 'Customer rejected', message: `Record that ${customer?.name ?? 'the customer'} rejected ${quotation.number} version ${v.version}? Create a revision to quote again.`, label: 'Record rejection', tone: 'danger', run: () => { void decide.run(false).then((r) => { if (r) setConfirm(null); }); } },
    cancel: { title: 'Cancel quotation', message: `Cancel ${quotation.number}? This closes the current version and any pending approval. It cannot be reopened — create a new quotation instead.`, label: 'Cancel quotation', tone: 'danger', run: () => { void cancel.run(undefined).then((r) => { if (r) setConfirm(null); }); } },
  };
  const loading = submit.loading || send.loading || decide.loading || cancel.loading;
  const timeline: Array<[string, string | undefined]> = [['Created', v.createdAt], ['Approved', v.approvedAt], ['Sent', v.sentAt], ['Customer decided', v.decidedAt]];

  return (
    <div>
      <PageHeader
        title={quotation.number}
        breadcrumb={<Crumb><Link to="/quotations" className="transition hover:text-slate-200">Quotations</Link></Crumb>}
        subtitle={customer ? <Link to={`/customers/${customer.id}`} className="transition hover:text-slate-100">{customer.name}</Link> : 'Customer record unavailable'}
        meta={(
          <>
            <StatusBadge status={v.status} />
            <Badge className="bg-white/[0.04] text-slate-300 ring-white/10">{v.currency}</Badge>
            {quotation.status === 'REVISED' && isCurrent && <Badge className="bg-violet-500/10 text-violet-300 ring-violet-400/25">Revised</Badge>}
          </>
        )}
        actions={(
          <>
            <Button variant="secondary" onClick={() => void download.run(undefined)} loading={download.loading}><Download className="h-4 w-4" />{isCurrent ? 'Download PDF' : 'Download PDF (current version)'}</Button>
            {writable && cur.status === 'DRAFT' && (
              <>
                <Link to={`/quotations/${id}/edit`}><Button variant="secondary"><Pencil className="h-4 w-4" />Edit draft</Button></Link>
                <Button onClick={() => setConfirm('submit')}>Submit</Button>
              </>
            )}
            {writable && cur.status === 'APPROVED' && <Button onClick={() => setConfirm('send')}><Send className="h-4 w-4" />Mark as sent</Button>}
            {writable && cur.status === 'SENT' && (
              <>
                <Button variant="success" onClick={() => setConfirm('accept')}><CheckCircle2 className="h-4 w-4" />Customer accepted</Button>
                <Button variant="danger" onClick={() => setConfirm('reject')}><XCircle className="h-4 w-4" />Rejected</Button>
              </>
            )}
            {writable && ['APPROVED', 'SENT', 'CUSTOMER_ACCEPTED', 'CUSTOMER_REJECTED', 'EXPIRED'].includes(cur.status) && (
              <Link to={`/quotations/${id}/edit`}><Button variant="secondary"><FilePenLine className="h-4 w-4" />Revise</Button></Link>
            )}
            {writable && cur.status !== 'CANCELLED' && <Button variant="ghost" className="text-rose-300 hover:text-rose-200" onClick={() => setConfirm('cancel')}><X className="h-4 w-4" />Cancel</Button>}
          </>
        )}
      />

      {versions.length > 1 && (
        <Tabs value={String(version)} onChange={(x) => setPickedVersion(Number(x))}>
          {versions.map((vv) => (
            <Tab key={vv.id} id={String(vv.version)} label={vv.version === cur.version ? `Version ${vv.version} (current)` : `Version ${vv.version}`} />
          ))}
        </Tabs>
      )}
      {!isCurrent && older.isLoading && <div className="mt-4"><LoadingBlock label="Loading version…" /></div>}
      {!isCurrent && older.error && <div className="mt-4"><ErrorState message={older.error.message} onRetry={() => void older.refetch()} /></div>}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title="Line items" subtitle={`${lines.length} line${lines.length === 1 ? '' : 's'} · unit prices in ${v.currency}`}>
            <DataTable<QuotationLine> columns={columns} rows={lines} dense emptyTitle="No line items" emptyDescription="This version has no lines yet." />
          </SectionCard>
          <SectionCard title="Commercial terms" subtitle="Terms saved with this version">
            <KeyValue columns={2} items={[
              { label: 'Valid until', value: fmtDate(v.validUntil) },
              { label: 'Payment terms', value: v.paymentTermsDays != null ? `${fmtNum(v.paymentTermsDays)} days from invoice` : '—' },
              { label: 'Delivery', value: v.deliveryDays != null || v.deliveryLocation ? [v.deliveryDays != null ? `Within ${fmtNum(v.deliveryDays)} days` : '', v.deliveryLocation ?? ''].filter(Boolean).join(' · ') : '—' },
              { label: 'Incoterms', value: v.incoterms ?? '—' },
              { label: 'Freight responsibility', value: v.freightResponsibility ? humanize(v.freightResponsibility) : '—' },
              { label: 'Packaging instructions', value: v.packagingInstructions ?? '—' },
            ]} />
            {(v.termsText || v.revisionNote) && (
              <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                {v.termsText && <div><p className="section-label mb-1">Terms</p><p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-300">{v.termsText}</p></div>}
                {v.revisionNote && <div><p className="section-label mb-1">Revision note</p><p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-300">{v.revisionNote}</p></div>}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Totals" subtitle="Calculated by RevCheck when the version was saved">
            <dl className="space-y-2 text-[13px]">
              <TotalRow label="Subtotal" value={money(v.subtotal)} />
              {Number(v.discountPct) !== 0 && <TotalRow label={`Discount (${fmtPct(v.discountPct, 2)})`} value={`− ${money(v.discountAmount)}`} />}
              {Number(v.shippingCharge) !== 0 && <TotalRow label="Shipping" value={money(v.shippingCharge)} />}
              {Number(v.toolingCharge) !== 0 && <TotalRow label="Tooling" value={money(v.toolingCharge)} />}
              {Number(v.packagingCharge) !== 0 && <TotalRow label="Packaging" value={money(v.packagingCharge)} />}
              <TotalRow label={`Tax (${fmtPct(v.taxPct, 2)})`} value={money(v.taxAmount)} />
            </dl>
            <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-3">
              <span className="text-[13.5px] font-semibold text-slate-100">Total</span>
              <span className="tabular text-[20px] font-semibold text-slate-50">{money(v.total)}</span>
            </div>
            <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
              <div className="flex items-baseline justify-between">
                <p className="section-label">Gross margin</p>
                <span className="text-[11px] text-amber-300/90">estimate</span>
              </div>
              <ProgressBar value={Math.min(100, Math.max(0, marginPct))} tone={onTarget ? 'success' : 'warning'} label={fmtPct(marginPct, 2)} />
              <div className="flex items-center justify-between text-[12px] text-slate-500">
                <span>Estimated cost <span className="tabular text-slate-300">{money(v.estimatedCost)}</span></span>
                <span>Target <span className="tabular text-slate-300">{fmtPct(target, 2)}</span></span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-slate-500">Margin = (total − estimated cost) ÷ total, based on the unit costs saved on each line.</p>
            </div>
          </SectionCard>

          <SectionCard title="Customer" subtitle={customer ? `${customer.code} · ${customer.currency}` : undefined}>
            {customer ? (
              <KeyValue columns={1} items={[
                { label: 'Contact', value: customer.email ?? customer.phone ?? '—' },
                { label: 'Billing address', value: address ? ADDRESS_KEYS.map((k) => address[k]).filter(Boolean).join(', ') : '—' },
                { label: 'Payment terms', value: `${fmtNum(customer.paymentTermsDays)} days` },
              ]} />
            ) : <p className="text-[13px] text-slate-500">The customer record for this quotation is no longer available.</p>}
          </SectionCard>

          <SectionCard title="History" subtitle="Status changes on this version">
            <ul className="space-y-2">
              {timeline.filter(([, at]) => at).map(([label, at]) => (
                <li key={label} className="flex items-center justify-between gap-3 text-[12.5px]">
                  <span className="flex items-center gap-2 text-slate-300"><Check className="h-3.5 w-3.5 text-brand-300" />{label}</span>
                  <span className="text-slate-500">{fmtDateTime(at)}</span>
                </li>
              ))}
              {!timeline.some(([, at]) => at) && <li className="text-[12.5px] text-slate-500">No status changes recorded.</li>}
            </ul>
            {d.approvalHistory.length > 0 && (
              <div className="mt-4 border-t border-white/[0.06] pt-4">
                <p className="section-label mb-2">Approval</p>
                <ul className="space-y-2">
                  {d.approvalHistory.map((f) => (
                    <li key={f.flowId} className="flex items-center justify-between gap-3 text-[12.5px]">
                      <StatusBadge status={f.status} />
                      <span className="text-slate-500">{fmtDateTime(f.completedAt ?? f.createdAt)}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/approvals" className="mt-2 inline-block text-[12px] font-medium text-brand-300 hover:text-brand-200">Open approval centre</Link>
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? confirms[confirm].title : ''}
        message={confirm ? confirms[confirm].message : ''}
        confirmLabel={confirm ? confirms[confirm].label : 'Confirm'}
        tone={confirm ? confirms[confirm].tone : 'danger'}
        loading={loading}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) confirms[confirm].run(); }}
      />
    </div>
  );
}
