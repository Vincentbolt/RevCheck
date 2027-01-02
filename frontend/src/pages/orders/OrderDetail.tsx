import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileSearch, GitPullRequestArrow, Receipt, ShieldCheck, Wallet, CheckSquare } from 'lucide-react';
import { api } from '../../api/client';
import { Button, PageHeader, SectionCard, KeyValue, StatusBadge, SeverityBadge, Tabs, Tab, ErrorState, LoadingBlock, ConfirmDialog, Badge, Select, Field, Input, Modal } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { usePlanUsage } from '../../hooks/usePlanUsage';
import { can, useAuth } from '../../stores/auth';
import { fmtDate, fmtDateTime, fmtMoney, fmtNum, fmtPct, humanize } from '../../lib/format';
import DiscrepancyDrawer from '../verification/DiscrepancyDrawer';

interface Order { agreedVersion?: number; id: string; number: string; revisionLabel?: string; status: string; currency: string; orderDate?: string; paymentTermsDays?: number; deliveryDays?: number; deliveryDate?: string; deliveryLocation?: string; incoterms?: string; freightResponsibility?: string; packagingInstructions?: string; requiresPartialShipment?: boolean; notes?: string; subtotal: number; discountPct: number; taxPct: number; total: number; productionStatus: string; productionProgressPct: number; verificationStatus: string; riskLevel?: string | null; quotationId?: string | null; createdAt: string; duplicate?: boolean; duplicateOfId?: string | null }
interface Line { id: string; productId?: string; description: string; partNumber?: string; customerPartNumber?: string; materialGrade?: string; drawingNumber?: string; drawingRevision?: string; tolerances?: string; finish?: string; quantity: number; unit: string; unitPrice: number; discountPct: number; lineTotal: number; matchStatus?: string; matchConfidence?: number; corrected?: boolean }
interface Cost { materialCost: number; labourCost: number; machineCost: number; toolingCost: number; subcontractCost: number; packagingCost: number; logisticsCost: number; overheadCost: number; source: string }
interface Detail { order: Order; customer: { id: string; name: string; code: string }; lines: Line[]; costs: Record<string, Cost>; quotation: { id: string; number: string; currentVersion: number } | null; approvals: Array<{ id: string; status: string; currentStep: number; createdAt: string }>; discrepancyCount: number; riskLevel?: string | null; profitability: Record<string, number> | null }
interface Discrepancy { id: string; number: string; fieldName: string; title: string; severity: string; status: string; category: string; financialImpact: number; impactType: string; expectedValue?: string; receivedValue?: string; description?: string; recommendedAction?: string }
interface Verification { discrepancies: Discrepancy[]; comparison: Array<{ orderLine: Line; quotationLine?: Partial<Line> | null; matchStatus: string; similarity?: number }>; snapshots: Array<Record<string, unknown>>; sessions: Array<Record<string, unknown>> }

export default function OrderDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? 'INR';
  const canWrite = user?.permissions?.includes('*') || user?.permissions?.includes('orders:write');
  const features = usePlanUsage()?.features;
  const hasChanges = features?.includes('CHANGE_MANAGEMENT') && can(user?.permissions, 'changes:read');
  const [invoiceTax, setInvoiceTax] = useState<string | null>(null);
  const [partial,split] = useState(false);
  const [targets,setTargets] = useState<Record<string,string>>({});
  const billed = useQuery({queryKey:['order',id,'billed'],enabled:invoiceTax!==null && partial,
    queryFn:()=>api.get<Record<string,number>>('/invoices/from-order/'+id+'/billed')});
  const invoice = useAction(async (tax: string) =>
    partial ? api.post<{id:string}>('/invoices/from-order/'+id+'/partial',{taxAmount:tax,targets:Object.fromEntries(Object.entries(targets).filter(([,v])=>v))}) :
    api.post<{id:string}>(`/invoices/from-order/${id}?taxAmount=${encodeURIComponent(tax)}`, {}),
    { invalidate: ['invoices', 'dashboard', 'change-requests', 'recovery', 'order'] });
  const [tab, setTab] = useState('overview');
  const [openDisc, setOpenDisc] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'cancel'>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkQuotation, setLinkQuotation] = useState('');
  const [production, setProduction] = useState<{ status: string; progress: number } | null>(null);

  const q = useQuery({ queryKey: ['order', id], queryFn: () => api.get<Detail>(`/orders/${id}`) });
  const verification = useQuery({ queryKey: ['order', id, 'verification'], queryFn: () => api.get<Verification>(`/orders/${id}/verification`) });
  const documents = useQuery({ queryKey: ['order', id, 'documents'], queryFn: () => api.get<Array<{ id: string; name: string; originalFilename?: string; category: string; status: string; currentVersion: number }>>(`/orders/${id}/documents`) });
  const changeRequests = useQuery({ queryKey: ['change-requests', 'order', id], enabled: !!hasChanges, queryFn: () => api.get<Array<{ id: string; number: string; title: string; status: string; additionalCost: number }>>('/change-requests', { purchaseOrderId: id, pageSize: 50 }) });
  const customerId = q.data?.data.customer.id;
  const quotations = useQuery({ queryKey: ['accepted-quotes', customerId], queryFn: () => api.get<Array<{id: string; number: string; version: number; currency: string}>>('/orders/accepted-quotes', { customerId }), enabled: linkOpen && !!customerId });

  const refresh = () => { void q.refetch(); void verification.refetch(); void documents.refetch(); if (hasChanges) void changeRequests.refetch(); };
  const run = useAction(async (action: { path: string; body?: unknown }) => api.post(`/orders/${id}/${action.path}`, action.body), { success: 'Order updated', invalidate: ['orders', 'order', '/orders', 'dashboard', 'approvals'], onError: () => undefined });

  const act = async (path: string, body?: unknown) => {
    const res = await run.run({ path, body });
    if (res) refresh();
    return res;
  };

  const d = q.data?.data;
  if (q.isLoading) return <LoadingBlock label="Loading order" />;
  if (q.error || !d) return <ErrorState message={q.error?.message ?? 'Order not found'} onRetry={() => void q.refetch()} />;
  const o = d.order;
  const p = d.profitability;
  const disc = verification.data?.data.discrepancies ?? [];
  const isReceived = o.status === 'RECEIVED' || o.status === 'UNDER_VERIFICATION' || o.status === 'VERIFIED';
  const costTotal = (l: Line) => { const c = d.costs[l.id]; return c ? c.materialCost + c.labourCost + c.machineCost + c.toolingCost + c.subcontractCost + c.packagingCost + c.logisticsCost + c.overheadCost : null; };

  return (
    <div>
      <PageHeader
        title={o.number}
        subtitle={`${d.customer.name} · ${d.customer.code}${o.revisionLabel && o.revisionLabel !== 'ORIGINAL' ? ` · revision ${o.revisionLabel}` : ''} · received ${fmtDateTime(o.createdAt)}`}
        breadcrumb={<Link to="/orders" className="inline-flex items-center gap-1 text-slate-400 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> Purchase orders</Link>}
        meta={<><StatusBadge status={o.status} /><StatusBadge status={o.verificationStatus} label={`Verification ${humanize(o.verificationStatus).toLowerCase()}`} />{d.riskLevel && d.riskLevel !== 'NONE' && <SeverityBadge severity={d.riskLevel} />}{o.duplicate && <Badge className="bg-orange-500/10 text-orange-300 ring-orange-400/25">Possible duplicate</Badge>}</>}
        actions={(
          <>
            {canWrite && isReceived && o.agreedVersion != null && <Button loading={run.loading} onClick={() => act('verify', undefined)}><ShieldCheck className="h-4 w-4" /> Run verification</Button>}
            <Link to={`/orders/${id}/compare`}><Button variant="secondary"><FileSearch className="h-4 w-4" /> Compare documents</Button></Link>
            {canWrite && <Link to={`/orders/${id}/edit`}><Button variant="secondary">Edit</Button></Link>}
            {canWrite && o.status === 'VERIFIED' && !!o.agreedVersion && <Button variant="success" loading={run.loading} onClick={() => act('submit', undefined)}><CheckSquare className="h-4 w-4" /> Submit for approval</Button>}
            {canWrite && !['CANCELLED', 'COMPLETED', 'IN_PRODUCTION'].includes(o.status) && <Button variant="ghost" onClick={() => setConfirm('cancel')}>Cancel order</Button>}
          </>
        )}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SectionCard title="Order value" subtitle={`${fmtNum(d.lines.length)} lines · tax ${fmtNum(o.taxPct)}%`}><p className="tabular text-[22px] font-semibold text-slate-50">{fmtMoney(o.total, o.currency)}</p></SectionCard>
        <SectionCard title="Profit exposure" subtitle={p ? `Gross profit ${fmtMoney(p.grossProfitOriginal, o.currency)} → ${fmtMoney(p.grossProfitCurrent, o.currency)}` : 'Run verification to calculate'}>
          <p className={`tabular text-[22px] font-semibold ${p && p.grossProfitCurrent < p.grossProfitOriginal ? 'text-rose-300' : 'text-slate-50'}`}>{p ? fmtMoney(Math.max(0, p.grossProfitOriginal - p.grossProfitCurrent), o.currency) : '—'}</p>
        </SectionCard>
        <SectionCard title="Margin" subtitle={p ? `Deterioration ${fmtNum(p.marginDeteriorationPts, 2)} pts` : 'Quoted vs current'}>
          <p className="tabular text-[22px] font-semibold text-slate-50">{p ? `${fmtPct(p.marginOriginalPct)} → ${fmtPct(p.marginCurrentPct)}` : '—'}</p>
        </SectionCard>
        <SectionCard title="Recoverable charges" subtitle="Approved changes not yet on an invoice">
          <p className="tabular text-[22px] font-semibold text-amber-300">{p ? fmtMoney(p.recoverableCharges, o.currency) : '—'}</p>
        </SectionCard>
      </div>

      <div className="mt-4">
        <Tabs value={tab} onChange={setTab}>
          <Tab id="overview" label="Overview" />
          <Tab id="lines" label="Lines" count={d.lines.length} />
          <Tab id="verification" label="Verification" count={disc.length} />
          {hasChanges && <Tab id="changes" label="Change requests" count={changeRequests.data?.data.length ?? undefined} />}
          <Tab id="documents" label="Documents" count={documents.data?.data.length ?? undefined} />
          <Tab id="costs" label="Costs & profitability" />
        </Tabs>
      </div>

      {tab === 'overview' && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SectionCard title="Commercial terms" className="lg:col-span-2">
            <KeyValue columns={3} items={[
              { label: 'Customer', value: <Link to={`/customers/${d.customer.id}`} className="text-brand-300 hover:text-brand-200">{d.customer.name}</Link> },
              { label: 'Order date', value: fmtDate(o.orderDate) },
              { label: 'Currency', value: o.currency },
              { label: 'Payment terms', value: `${o.paymentTermsDays ?? '—'} days` },
              { label: 'Delivery', value: o.deliveryDate ? fmtDate(o.deliveryDate) : `${o.deliveryDays ?? '—'} days` },
              { label: 'Delivery location', value: o.deliveryLocation },
              { label: 'Incoterms', value: o.incoterms },
              { label: 'Freight responsibility', value: humanize(o.freightResponsibility) },
              { label: 'Partial shipments', value: o.requiresPartialShipment ? 'Allowed' : 'Not allowed' },
              { label: 'Quotation', value: d.quotation ? <Link to={`/quotations/${d.quotation.id}`} className="text-brand-300 hover:text-brand-200">{d.quotation.number} · {o.agreedVersion ? 'v' + o.agreedVersion : 'Confirm version'}</Link> : <span className="text-amber-300">Not linked</span> },
              { label: 'Packaging', value: o.packagingInstructions },
              { label: 'Notes', value: o.notes },
            ]} />
            {isReceived && canWrite && <div className="mt-4"><Button variant="secondary" size="sm" onClick={() => setLinkOpen(true)}>Select accepted quotation</Button></div>}
          </SectionCard>
          <div className="space-y-4">
            <SectionCard title="Production" actions={canWrite && o.status === 'APPROVED' ? <Button variant="secondary" size="sm" onClick={() => setProduction({ status: o.productionStatus === 'NOT_STARTED' ? 'IN_PROGRESS' : o.productionStatus, progress: o.productionProgressPct })}>Update</Button> : undefined}>
              <StatusBadge status={o.productionStatus} />
              <div className="mt-3 h-1.5 bg-white/[0.05]"><div className="h-full bg-brand-500" style={{ width: `${o.productionProgressPct}%` }} /></div>
              <p className="mt-2 text-[12px] text-slate-500">{fmtNum(o.productionProgressPct)}% complete</p>
            </SectionCard>
            <SectionCard title="Approvals">
              {d.approvals.length ? (
                <ul className="space-y-2">
                  {d.approvals.map((a) => <li key={a.id} className="flex items-center justify-between text-[12.5px]"><Link to="/approvals" className="text-slate-200 hover:text-white">Approval flow · step {a.currentStep + 1}</Link><StatusBadge status={a.status} /></li>)}
                </ul>
              ) : <p className="text-[12.5px] text-slate-500">No approval flow. Orders without a matching policy are auto-approved on submission.</p>}
            </SectionCard>
            <SectionCard title="Open findings" subtitle={disc.length ? `${disc.filter((x) => x.status === 'OPEN').length} open · ${disc.filter((x) => x.severity === 'CRITICAL').length} critical` : 'No discrepancies detected'}>
              {disc.length ? <Button variant="secondary" size="sm" onClick={() => setTab('verification')}>Review {disc.length} finding{disc.length === 1 ? '' : 's'}</Button> : <p className="text-[12.5px] text-slate-500">Run verification after linking a quotation.</p>}
            </SectionCard>
          </div>
        </div>
      )}

      {tab === 'lines' && (
        <div className="card mt-4 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/[0.05] text-[12.5px]">
              <thead className="bg-white/[0.02]"><tr>{['#', 'Description', 'Part no.', 'Customer part', 'Material', 'Drawing', 'Qty', 'Unit', 'Unit price', 'Disc.', 'Line total', 'Match', 'Unit cost'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-white/[0.04]">
                {d.lines.map((l, i) => (
                  <tr key={l.id} className="hover:bg-white/[0.03]">
                    <td className="td text-slate-500">{i + 1}</td>
                    <td className="td text-slate-100">{l.description}{l.corrected && <span className="ml-2 text-[10px] uppercase tracking-wider text-brand-300">corrected</span>}</td>
                    <td className="td font-mono text-slate-300">{l.partNumber}</td>
                    <td className="td font-mono text-slate-400">{l.customerPartNumber}</td>
                    <td className="td text-slate-300">{l.materialGrade}</td>
                    <td className="td font-mono text-slate-400">{l.drawingNumber}{l.drawingRevision ? ` ${l.drawingRevision}` : ''}</td>
                    <td className="td tabular text-slate-200">{fmtNum(l.quantity, 2)}</td>
                    <td className="td text-slate-400">{l.unit}</td>
                    <td className="td tabular text-slate-200">{fmtMoney(l.unitPrice, o.currency)}</td>
                    <td className="td tabular text-slate-400">{fmtNum(l.discountPct, 2)}%</td>
                    <td className="td tabular text-right font-semibold text-slate-100">{fmtMoney(l.lineTotal, o.currency)}</td>
                    <td className="td">{l.matchStatus ? <StatusBadge status={l.matchStatus} /> : <span className="text-slate-600">—</span>}</td>
                    <td className="td tabular text-slate-400">{costTotal(l) !== null ? fmtMoney(costTotal(l)!, o.currency) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end border-t border-white/[0.06] px-6 py-3 text-[13px]"><span className="text-slate-400">Subtotal</span><span className="tabular ml-6 font-semibold text-slate-100">{fmtMoney(o.subtotal, o.currency)}</span></div>
          <div className="flex justify-end border-t border-white/[0.06] px-6 py-3 text-[13px]"><span className="text-slate-400">Tax ({fmtNum(o.taxPct)}%)</span><span className="tabular ml-6 font-semibold text-slate-100">{fmtMoney(o.total - o.subtotal, o.currency)}</span></div>
          <div className="flex justify-end border-t border-white/[0.06] px-6 py-3 text-[14px]"><span className="font-semibold text-slate-200">Total</span><span className="tabular ml-6 font-semibold text-slate-50">{fmtMoney(o.total, o.currency)}</span></div>
        </div>
      )}

      {tab === 'verification' && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SectionCard title="Findings" className="lg:col-span-2" flush subtitle={verification.isLoading ? 'Loading…' : `${disc.length} finding${disc.length === 1 ? '' : 's'} from the latest verification`}>
            {verification.isLoading ? <LoadingBlock /> : disc.length ? (
              <ul className="divide-y divide-white/[0.04]">
                {disc.map((x) => (
                  <li key={x.id}>
                    <button onClick={() => setOpenDisc(x.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03]">
                      <SeverityBadge severity={x.severity} />
                      <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium text-slate-100">{x.title}</p><p className="truncate text-[12px] text-slate-500">{x.number} · {humanize(x.category)} · {humanize(x.fieldName)}</p></div>
                      <div className="text-right"><p className="tabular text-[13px] font-semibold text-slate-100">{x.financialImpact ? fmtMoney(x.financialImpact, o.currency) : '—'}</p><StatusBadge status={x.status} /></div>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="px-4 py-6 text-[12.5px] text-slate-500">No discrepancies. {o.verificationStatus === 'PENDING' ? 'Run verification to compare this order with its quotation.' : ''}</p>}
          </SectionCard>
          <SectionCard title="Profitability snapshot" subtitle="Original = quoted · Current = after accepted changes">
            {p ? (
              <dl className="space-y-2.5 text-[12.5px]">
                {[['Quoted revenue', p.quotedRevenue, p.revisedRevenue], ['Expected cost', p.expectedCostOriginal, p.expectedCostCurrent], ['Gross profit', p.grossProfitOriginal, p.grossProfitCurrent]].map(([label, a, b]) => (
                  <div key={String(label)} className="grid grid-cols-[1fr_auto_auto] items-center gap-3"><dt className="text-slate-400">{label}</dt><dd className="tabular text-slate-300">{fmtMoney(Number(a), o.currency)}</dd><dd className={`tabular font-semibold ${Number(b) < Number(a) ? 'text-rose-300' : 'text-slate-100'}`}>{fmtMoney(Number(b), o.currency)}</dd></div>
                ))}
                <div className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-t border-white/[0.08] pt-2"><dt className="text-slate-400">Margin</dt><dd className="tabular text-slate-300">{fmtPct(p.marginOriginalPct)}</dd><dd className="tabular font-semibold text-slate-100">{fmtPct(p.marginCurrentPct)}</dd></div>
                <p className="pt-1 text-[11.5px] leading-relaxed text-slate-500">Deterioration {fmtNum(p.marginDeteriorationPts, 2)} points. Calculated with exact decimal arithmetic from the order lines and their cost breakdowns.</p>
              </dl>
            ) : <p className="text-[12.5px] text-slate-500">No snapshot yet.</p>}
          </SectionCard>
        </div>
      )}

      {tab === 'changes' && (
        <SectionCard className="mt-4" title="Change requests for this order" actions={canWrite && <Link to={`/change-requests?new=1&order=${id}`}><Button size="sm" variant="secondary"><GitPullRequestArrow className="h-3.5 w-3.5" /> Log change</Button></Link>} flush>
          {changeRequests.data?.data.length ? (
            <ul className="divide-y divide-white/[0.04]">
              {changeRequests.data.data.map((c) => <li key={c.id}><Link to={`/change-requests/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium text-slate-100">{c.title}</p><p className="font-mono text-[11.5px] text-slate-500">{c.number}</p></div><span className="tabular text-[13px] font-semibold text-slate-200">{fmtMoney(c.additionalCost, o.currency)}</span><StatusBadge status={c.status} /></Link></li>)}
            </ul>
          ) : <p className="px-4 py-6 text-[12.5px] text-slate-500">No change requests recorded for this order.</p>}
        </SectionCard>
      )}

      {tab === 'documents' && (
        <SectionCard className="mt-4" title="Source documents" actions={<Link to="/documents?upload=1"><Button size="sm" variant="secondary">Upload document</Button></Link>} flush>
          {documents.data?.data.length ? (
            <ul className="divide-y divide-white/[0.04]">
              {documents.data.data.map((doc) => <li key={doc.id}><Link to={`/documents/${doc.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"><FileSearch className="h-4 w-4 text-slate-500" /><div className="min-w-0 flex-1"><p className="truncate text-[13px] text-slate-100">{doc.originalFilename ?? doc.name}</p><p className="text-[11.5px] text-slate-500">{humanize(doc.category)} · version {doc.currentVersion}</p></div><StatusBadge status={doc.status} /></Link></li>)}
            </ul>
          ) : <p className="px-4 py-6 text-[12.5px] text-slate-500">No documents attached to this order.</p>}
        </SectionCard>
      )}

      {tab === 'costs' && (
        <SectionCard className="mt-4" title="Cost breakdown by line" subtitle="Standard costs from the product master, or the actuals recorded against the order line" flush>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/[0.05] text-[12.5px]">
              <thead className="bg-white/[0.02]"><tr>{['Line', 'Material', 'Labour', 'Machine', 'Tooling', 'Subcontract', 'Packaging', 'Logistics', 'Overhead', 'Total unit cost', 'Revenue', 'Gross profit'].map((h) => <th key={h} className="th text-right">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-white/[0.04]">
                {d.lines.map((l) => { const c = d.costs[l.id]; const t = costTotal(l); return (
                  <tr key={l.id} className="hover:bg-white/[0.03]">
                    <td className="td text-left text-slate-100">{l.description}</td>
                    {c ? [c.materialCost, c.labourCost, c.machineCost, c.toolingCost, c.subcontractCost, c.packagingCost, c.logisticsCost, c.overheadCost].map((v, i) => <td key={i} className="td tabular text-right text-slate-300">{fmtNum(v, 2)}</td>) : <td colSpan={8} className="td text-right text-slate-600">No cost recorded</td>}
                    <td className="td tabular text-right font-semibold text-slate-100">{t !== null ? fmtNum(t, 2) : '—'}</td>
                    <td className="td tabular text-right text-slate-300">{fmtMoney(l.lineTotal, o.currency)}</td>
                    <td className={`td tabular text-right font-semibold ${t !== null && l.lineTotal - t * l.quantity < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>{t !== null ? fmtMoney(l.lineTotal - t * l.quantity, o.currency) : '—'}</td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-6 border-t border-white/[0.06] px-6 py-4 text-[12.5px]"><span className="flex items-center gap-2 text-slate-400"><Wallet className="h-4 w-4" /> Margin is revenue less cost per line; aggregated figures live in the profitability snapshot.</span></div>
        </SectionCard>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {hasChanges && can(user?.permissions, 'changes:write') && ['APPROVED', 'IN_PRODUCTION', 'COMPLETED'].includes(o.status) &&
          <Button variant="secondary" onClick={() => navigate(`/change-requests?new=1&order=${id}`)}><GitPullRequestArrow size={16}/> Log a customer change</Button>}
        {features?.includes('RECOVERY') && can(user?.permissions, 'recovery:write') && ['APPROVED', 'IN_PRODUCTION', 'COMPLETED'].includes(o.status) &&
          <Button variant="secondary" onClick={() => {split(false);setTargets({});setInvoiceTax('');}}><Receipt size={16}/> Create invoice from order</Button>}
        <Modal open={invoiceTax !== null} onClose={() => setInvoiceTax(null)} title="Create invoice from order" size="sm"
          footer={<Button disabled={invoice.loading || (partial && (billed.isFetching || !billed.data || billed.isError || !Object.values(targets).some(Boolean))) || !/^\d+(?:\.\d{1,2})?$/.test(invoiceTax ?? '')} loading={invoice.loading} onClick={async () => {
            if (invoiceTax === null) return;
            const result = await invoice.run(invoiceTax);
            if (result) navigate('/invoices/' + result.id);
          }}>Create invoice</Button>}>
          <p className="mb-3 text-sm">Order {o.number} · {o.currency} · Tax rate {fmtNum(o.taxPct)}%. Check earlier revisions and enter tax for this invoice only.</p>
          <label className="block text-sm"><input type="checkbox" checked={partial} onChange={e=>split(e.target.checked)}/> Bill selected quantities</label>
          {!partial ? <p className="my-2 text-sm">All remaining quantities and approved extras will be billed.</p> :
            <div className="my-3 max-h-60 space-y-2 overflow-auto">
              <p className="text-sm">Enter the total through this delivery. If 40 were billed and 20 more shipped, enter 60. Leave other lines blank. Extras stay unbilled.</p>
              {billed.isError ? <p role="alert">Cannot check earlier invoices. Reopen to retry.</p> : billed.data && d.lines.map(l=>{
                const prior=Number(billed.data.data[l.id] || 0);
                return <Field key={l.id} label={l.description+' · '+prior+' of '+l.quantity+' billed'}>
                  <Input aria-label={'Cumulative '+l.description} type="number" min={prior} max={l.quantity} step="0.0001" disabled={prior>=l.quantity}
                    value={targets[l.id] ?? ''} onChange={e=>setTargets({...targets,[l.id]:e.target.value})}/>
                </Field>;
              })}
            </div>}
          <Field label="Confirmed invoice tax amount" required hint="Enter 0 only when no tax applies.">
            <Input aria-label="Confirmed invoice tax amount" inputMode="decimal" value={invoiceTax ?? ''} onChange={e => setInvoiceTax(e.target.value)}/>
          </Field>
        </Modal>
        <Link to={`/orders/${id}/compare`}><Button variant="ghost">Open comparison workspace</Button></Link>
      </div>

      <DiscrepancyDrawer id={openDisc} onClose={() => { setOpenDisc(null); refresh(); }} />
      <ConfirmDialog open={confirm === 'cancel'} title="Cancel this order?" message={`PO ${o.number} will be cancelled and excluded from production. Verification history is retained.`} confirmLabel="Cancel order" loading={run.loading} onConfirm={async () => { await act('cancel', { reason: 'Cancelled by user' }); setConfirm(null); }} onCancel={() => setConfirm(null)} />
      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title="Select accepted quotation" description="Changing the link cancels any pending approval. Run verification again before submitting." size="sm" footer={<><Button variant="secondary" onClick={() => setLinkOpen(false)}>Cancel</Button><Button loading={run.loading} disabled={!linkQuotation} onClick={async () => { const [quotationId, version] = linkQuotation.split('/'); await act('link-quotation?version=' + version, { quotationId }); setLinkOpen(false); }}>Link</Button></>}>
        <Field label="Quotation" required><Select value={linkQuotation} onChange={(e) => setLinkQuotation(e.target.value)}><option value="">Select…</option>{(quotations.data?.data ?? []).map((qt) => <option key={qt.id + '/' + qt.version} value={qt.id + '/' + qt.version}>{qt.number} · v{qt.version} · {qt.currency}</option>)}</Select></Field>
      </Modal>
      {production && (
        <Modal open onClose={() => setProduction(null)} title="Update production status" size="sm" footer={<><Button variant="secondary" onClick={() => setProduction(null)}>Cancel</Button><Button loading={run.loading} onClick={async () => { if (await act('production', { status: production.status, progressPct: production.progress })) setProduction(null); }}>Save</Button></>}>
          <Field label="Status"><Select value={production.status} onChange={(e) => setProduction({ status: e.target.value, progress: e.target.value === 'COMPLETED' ? 100 : e.target.value === 'NOT_STARTED' ? 0 : production.progress })}>{['NOT_STARTED', 'IN_PROGRESS', 'PAUSED', 'COMPLETED'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
          <Field label={`Progress (${production.progress}%)`}><input type="range" disabled={['NOT_STARTED', 'COMPLETED'].includes(production.status)} min={0} max={100} value={production.progress} onChange={(e) => setProduction({ ...production, progress: Number(e.target.value) })} className="mt-2 w-full accent-brand-500" /></Field>
        </Modal>
      )}
    </div>
  );
}
