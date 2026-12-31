import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Check, Play, Scale } from 'lucide-react';
import { api } from '../../api/client';
import { useAction } from '../../hooks/useAction';
import { can, useAuth } from '../../stores/auth';
import {
  Badge, Button, Crumb, EmptyState, ErrorState, HelpTip, LoadingBlock, PageHeader, SectionCard, SeverityBadge, StatusBadge, Tab, Tabs,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtDate, fmtDateTime, fmtMoney, fmtMoneyExact, fmtNum, fmtPct, humanize, statusClass } from '../../lib/format';
import { DiscrepancyDrawer, type Discrepancy } from '../verification/Discrepancies';

interface OrderHeader {
  id: string; number: string; revisionLabel?: string | null; status: string; verificationStatus?: string | null; riskLevel?: string | null; currency: string;
  agreedVersion?: number; quotationId?: string | null; customerId: string; total: number | string; paymentTermsDays?: number | null; deliveryDays?: number | null; deliveryDate?: string | null;
  deliveryLocation?: string | null; incoterms?: string | null; freightResponsibility?: string | null; packagingInstructions?: string | null;
}
interface Line {
  id: string; description: string; partNumber?: string | null; customerPartNumber?: string | null; materialGrade?: string | null; drawingNumber?: string | null;
  drawingRevision?: string | null; finish?: string | null; tolerances?: string | null; quantity: number | string; unit?: string | null; unitPrice: number | string;
  discountPct?: number | string; lineTotal?: number | string; matchStatus?: string | null; matchConfidence?: number | string | null; quotationLineId?: string | null;
}
interface QuotationVersion {
  id: string; version: number; status: string; currency: string; total?: number | string; validUntil?: string | null; paymentTermsDays?: number | null; deliveryDays?: number | null;
  deliveryLocation?: string | null; incoterms?: string | null; freightResponsibility?: string | null; packagingInstructions?: string | null;
}
interface OrderDetail { order: OrderHeader; customer: { id: string; name: string }; lines: Line[]; quotation?: { id: string; number: string; status: string } | null; discrepancyCount?: number; riskLevel?: string | null }
// Null sides are omitted from the JSON (quotationLine absent = extra order line, orderLine absent = quoted line missing from the order).
interface ComparisonRow { quotationLine?: Line | null; orderLine?: Line | null; matchStatus: string }
interface Session {
  id: string; mode: string; status: string; linesCompared: number; fieldsCompared: number; discrepanciesFound: number; criticalCount: number;
  totalFinancialImpact: number | string; startedAt?: string | null; completedAt?: string | null;
}
interface Snapshot {
  id: string; createdAt: string; snapshotType: string; currency: string; quotedRevenue: number | string; revisedRevenue: number | string;
  expectedCostOriginal: number | string; expectedCostCurrent: number | string; grossProfitOriginal: number | string; grossProfitCurrent: number | string;
  marginOriginalPct: number | string; marginCurrentPct: number | string; marginDeteriorationPts: number | string; recoverableCharges: number | string;
}
interface Verification { sessions: Session[]; snapshots: Snapshot[]; comparison: ComparisonRow[]; discrepancies: Discrepancy[] }
interface QuotationDetail { quotation: { id: string; number: string }; current: QuotationVersion }

const MATCH_LABEL: Record<string, string> = { MATCHED: 'Matched', MISMATCH: 'Mismatch', MISSING: 'Missing from order', EXTRA: 'Extra — not quoted', UNMATCHED: 'Not matched' };

const norm = (v?: string | null) => (v ?? '').toString().trim().toLowerCase().replace(/\s+/g, ' ');
const numEq = (a?: number | string | null, b?: number | string | null) => ((a == null || a === '') && (b == null || b === '')) || Number(a) === Number(b);
const qty = (l: Line) => (l.quantity != null ? `${fmtNum(l.quantity, 2)}${l.unit ? ` ${l.unit}` : ''}` : '—');

export default function ComparisonWorkspace() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const canWrite = can(user?.permissions, 'orders:write');
  const currency = user?.organization?.currency ?? 'INR';
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [tab, setTab] = useState('all');

  const detail = useQuery({ queryKey: ['/orders', id, 'detail'], queryFn: () => api.get<OrderDetail>(`/orders/${id}`), enabled: Boolean(id) });
  const comparison = useQuery({ queryKey: ['/orders', id, 'comparison'], queryFn: () => api.get<ComparisonRow[]>(`/orders/${id}/comparison`), enabled: Boolean(id) });
  const verification = useQuery({ queryKey: ['/orders', id, 'verification'], queryFn: () => api.get<Verification>(`/orders/${id}/verification`), enabled: Boolean(id) });
  const profitability = useQuery({ queryKey: ['/orders', id, 'profitability'], queryFn: () => api.get<Snapshot[]>(`/orders/${id}/profitability`), enabled: Boolean(id) });
  const quotationId = detail.data?.data.order.quotationId;
  const version = detail.data?.data.order.agreedVersion;
  const quotation = useQuery({ queryKey: ['/quotations', quotationId, version], queryFn: () => api.get<QuotationDetail>(`/quotations/${quotationId}/versions/${version}`), enabled: Boolean(quotationId && version) });

  const verify = useAction(() => api.post<{ session: Session; discrepancies: Discrepancy[] }>(`/orders/${id}/verify`), {
    success: (r) => (r.discrepancies.length
      ? `Verification complete — ${r.discrepancies.length} finding${r.discrepancies.length === 1 ? '' : 's'}, ${r.session.criticalCount} critical`
      : 'Verification complete — no discrepancies found by the configured checks'),
    invalidate: ['/orders', '/discrepancies', '/dashboard'],
  });

  const o = detail.data?.data.order;
  const customer = detail.data?.data.customer;
  const qv = quotation.data?.data.current;
  const rows = comparison.data?.data ?? [];
  const discs = (verification.data?.data.discrepancies ?? []).filter((d) => d.status !== 'SUPERSEDED');
  const sessions = verification.data?.data.sessions ?? [];
  const latestSession = sessions[0];
  const snapshots = profitability.data?.data ?? verification.data?.data.snapshots ?? [];
  const current = snapshots.find((s) => s.snapshotType === 'CURRENT') ?? snapshots[0];
  const original = snapshots.find((s) => s.snapshotType === 'ORIGINAL');

  const discsFor = (row: ComparisonRow) => discs.filter((d) => (row.orderLine && (d as unknown as { purchaseOrderLineId?: string }).purchaseOrderLineId === row.orderLine.id) || (row.quotationLine && (d as unknown as { quotationLineId?: string }).quotationLineId === row.quotationLine.id));
  const headerDisc = (field: string) => discs.find((d) => !(d as unknown as { purchaseOrderLineId?: string }).purchaseOrderLineId && !(d as unknown as { quotationLineId?: string }).quotationLineId && d.fieldName === field);

  const counts = useMemo(() => ({
    all: rows.length,
    findings: rows.filter((r) => discsFor(r).length > 0).length,
    matched: rows.filter((r) => r.matchStatus === 'MATCHED').length,
    attention: rows.filter((r) => r.matchStatus !== 'MATCHED').length,
  }), [rows, discs]);
  const visible = tab === 'all' ? rows : tab === 'findings' ? rows.filter((r) => discsFor(r).length > 0) : tab === 'matched' ? rows.filter((r) => r.matchStatus === 'MATCHED') : rows.filter((r) => r.matchStatus !== 'MATCHED');

  // ── Panel A: header terms ─────────────────────────────────────────────────
  const terms = useMemo(() => {
    if (!o) return [];
    const both = (f: string) => norm(qv?.[f as keyof QuotationVersion] as string | null | undefined) === norm(o[f as keyof OrderHeader] as string | null | undefined);
    return [
      { key: 'paymentTermsDays', label: 'Payment terms', quoted: qv?.paymentTermsDays != null ? `${qv.paymentTermsDays} days` : '', received: o.paymentTermsDays != null ? `${o.paymentTermsDays} days` : '', same: numEq(qv?.paymentTermsDays, o.paymentTermsDays) },
      { key: 'deliveryDays', label: 'Delivery', quoted: qv?.deliveryDays != null ? `${qv.deliveryDays} days from order date` : '', received: [o.deliveryDays != null ? `${o.deliveryDays} days from order date` : '', o.deliveryDate ? `by ${fmtDate(o.deliveryDate)}` : ''].filter(Boolean).join(' · '), same: numEq(qv?.deliveryDays, o.deliveryDays) },
      { key: 'deliveryLocation', label: 'Delivery location', quoted: qv?.deliveryLocation ?? '', received: o.deliveryLocation ?? '', same: both('deliveryLocation') },
      { key: 'incoterms', label: 'Incoterms', quoted: qv?.incoterms ?? '', received: o.incoterms ?? '', same: both('incoterms') },
      { key: 'freightResponsibility', label: 'Freight responsibility', quoted: humanize(qv?.freightResponsibility), received: humanize(o.freightResponsibility), same: both('freightResponsibility') },
      { key: 'packagingInstructions', label: 'Packaging instructions', quoted: qv?.packagingInstructions ?? '', received: o.packagingInstructions ?? '', same: both('packagingInstructions') },
      { key: 'currency', label: 'Currency', quoted: qv?.currency ?? '', received: o.currency ?? '', same: both('currency') },
    ];
  }, [qv, o]);
  const differing = terms.filter((t) => !t.same).length;

  // ── Panel B: line differences ─────────────────────────────────────────────
  const specs = [
    { key: 'quantity', label: 'Quantity', get: qty, differs: (a: Line, b: Line) => !numEq(a.quantity, b.quantity) },
    { key: 'unitPrice', label: 'Unit price', get: (l: Line) => fmtMoneyExact(l.unitPrice, o?.currency ?? currency), differs: (a: Line, b: Line) => !numEq(a.unitPrice, b.unitPrice) },
    { key: 'materialGrade', label: 'Material grade', get: (l: Line) => l.materialGrade || '—', differs: (a: Line, b: Line) => norm(a.materialGrade) !== norm(b.materialGrade) },
    { key: 'drawingRevision', label: 'Drawing revision', get: (l: Line) => (l.drawingRevision ? `${l.drawingNumber ? `${l.drawingNumber} ` : ''}${l.drawingRevision}` : '—'), differs: (a: Line, b: Line) => norm(a.drawingRevision) !== norm(b.drawingRevision) || norm(a.drawingNumber) !== norm(b.drawingNumber) },
    { key: 'finish', label: 'Finish', get: (l: Line) => l.finish || '—', differs: (a: Line, b: Line) => norm(a.finish) !== norm(b.finish) },
  ];

  const LineCell = ({ line, tone }: { line: Line | null; tone: 'quoted' | 'received' }) => line ? (
    <div className="min-w-[220px] max-w-[300px]">
      <p className={`truncate text-[13.5px] font-medium ${tone === 'quoted' ? 'text-slate-100' : 'text-slate-100'}`} title={line.description}>{line.description}</p>
      <p className="truncate font-mono text-[11px] text-slate-500">{[line.partNumber, line.customerPartNumber].filter(Boolean).join(' · ') || '—'}</p>
      <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12px]">
        {specs.map((s) => (
          <div key={s.key} className="contents">
            <dt className="text-slate-600">{s.label}</dt>
            <dd className="truncate text-slate-300" title={s.get(line)}>{s.get(line)}</dd>
          </div>
        ))}
      </dl>
    </div>
  ) : <span className="text-[12.5px] italic text-slate-600">{tone === 'quoted' ? 'Not on the quotation' : 'Not on the order'}</span>;

  const lineColumns: Array<Column<ComparisonRow & { id: string }>> = [
    { key: 'matchStatus', header: 'Status', render: (r) => <Badge className={statusClass(r.matchStatus)}>{MATCH_LABEL[r.matchStatus] ?? humanize(r.matchStatus)}</Badge> },
    { key: 'quoted', header: 'Quotation line', render: (r) => <LineCell line={r.quotationLine ?? null} tone="quoted" /> },
    { key: 'arrow', header: '', render: () => <ArrowRight className="h-4 w-4 text-slate-600" /> },
    { key: 'received', header: 'Order line', render: (r) => <LineCell line={r.orderLine ?? null} tone="received" /> },
    { key: 'differences', header: 'Differences', render: (r) => {
      const list = r.quotationLine && r.orderLine ? specs.filter((s) => s.differs(r.quotationLine!, r.orderLine!)) : [];
      if (!r.quotationLine || !r.orderLine) return <span className="text-[12px] text-slate-500">{r.quotationLine ? 'Quoted but not ordered' : 'Ordered without a quotation line'}</span>;
      if (!list.length) return <span className="inline-flex items-center gap-1 text-[12px] text-emerald-300"><Check className="h-3.5 w-3.5" /> Identical on compared terms</span>;
      return (
        <ul className="space-y-1">
          {list.map((s) => (
            <li key={s.key} className="text-[12px]">
              <span className="text-slate-500">{s.label}</span>{' '}
              <span className="text-slate-300 line-through decoration-rose-400/60">{s.get(r.quotationLine!)}</span>
              <ArrowRight className="mx-1 inline h-3 w-3 text-slate-600" />
              <span className="font-semibold text-rose-200">{s.get(r.orderLine!)}</span>
            </li>
          ))}
        </ul>
      );
    } },
    { key: 'similarity', header: 'Similarity', align: 'right', render: (r) => {
      const c = r.orderLine?.matchConfidence;
      return c != null && c !== '' ? <span className="tabular text-slate-300">{fmtPct(Number(c) * 100, 0)}</span> : <span className="text-slate-600">—</span>;
    } },
    { key: 'findings', header: 'Findings', align: 'right', render: (r) => {
      const n = discsFor(r).length;
      return n ? <Badge className="bg-rose-500/10 text-rose-300 ring-rose-400/25">{n} finding{n === 1 ? '' : 's'}</Badge> : <span className="text-slate-600">—</span>;
    } },
  ];
  const tableRows = useMemo(() => rows.map((r, i) => ({ ...r, id: `${r.quotationLine?.id ?? 'q'}-${r.orderLine?.id ?? 'o'}-${i}` })), [rows]);

  // ── Panel C: profitability ────────────────────────────────────────────────
  const money = (n?: number | string | null) => (n == null ? '—' : fmtMoney(n, current?.currency ?? o?.currency ?? currency));
  const delta = (a?: number | string | null, b?: number | string | null) => (a == null || b == null ? null : Number(b) - Number(a));
  const profitRows = current ? [
    { key: 'revenue', label: 'Revenue', original: original?.quotedRevenue ?? current.quotedRevenue, current: current.revisedRevenue ?? current.quotedRevenue },
    { key: 'cost', label: 'Expected cost', original: original?.expectedCostOriginal ?? current.expectedCostOriginal, current: current.expectedCostCurrent },
    { key: 'gp', label: 'Gross profit', original: original?.grossProfitOriginal ?? current.grossProfitOriginal, current: current.grossProfitCurrent },
  ] : [];

  if (detail.error) {
    return (
      <div>
        <PageHeader title="Comparison" breadcrumb={<><Crumb><Link to="/orders">Purchase orders</Link></Crumb></>} />
        <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />
      </div>
    );
  }
  if (!o || !customer) return <div><PageHeader title="Comparison" /><LoadingBlock label="Loading order" /></div>;

  return (
    <div>
      <PageHeader
        title={`${o.number} · Comparison`}
        breadcrumb={<><Crumb><Link to="/orders" className="hover:text-slate-200">Purchase orders</Link></Crumb><Crumb><Link to={`/orders/${o.id}`} className="hover:text-slate-200">{o.number}</Link></Crumb></>}
        subtitle={`${customer.name} · revision ${o.revisionLabel ?? 'ORIGINAL'} · order value ${fmtMoney(o.total, o.currency)}`}
        meta={(
          <>
            {o.riskLevel && <SeverityBadge severity={o.riskLevel} />}
            <StatusBadge status={o.status} />
            {o.verificationStatus && <StatusBadge status={o.verificationStatus} label={`Verification ${humanize(o.verificationStatus).toLowerCase()}`} />}
            {detail.data?.data.quotation && <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">Quotation {detail.data.data.quotation.number}</Badge>}
          </>
        )}
        actions={(
          <>
            <Link to={`/orders/${o.id}`}><Button variant="secondary">Order details</Button></Link>
            {canWrite && <Button loading={verify.loading} disabled={!o.agreedVersion} onClick={() => void verify.run(undefined as never)} title={!o.agreedVersion ? 'Link the order to a quotation first' : 'Compare every quoted line and header term against the received order'}><Play className="h-4 w-4" /> Run verification</Button>}
          </>
        )}
      />

      {latestSession && (
        <div className="card mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 text-[12.5px] text-slate-400">
          <span className="section-label">Last verification</span>
          <span>{fmtDateTime(latestSession.completedAt ?? latestSession.startedAt)}</span>
          <span><span className="font-semibold text-slate-200">{latestSession.linesCompared}</span> lines compared</span>
          <span><span className="font-semibold text-slate-200">{latestSession.fieldsCompared}</span> terms checked</span>
          <span><span className={`font-semibold ${latestSession.discrepanciesFound ? 'text-rose-300' : 'text-emerald-300'}`}>{latestSession.discrepanciesFound}</span> findings{latestSession.criticalCount ? <span className="text-rose-300"> · {latestSession.criticalCount} critical</span> : null}</span>
          <span><span className="font-semibold text-slate-200">{money(latestSession.totalFinancialImpact)}</span> calculated impact</span>
          <StatusBadge status={latestSession.status} />
        </div>
      )}

      {/* ── Panel A ── Header terms */}
      <SectionCard
        title="Header terms"
        subtitle={qv ? `Quotation ${quotation.data?.data.quotation.number} v${qv.version} against the received order${differing ? ` — ${differing} term${differing === 1 ? '' : 's'} differ` : ' — all terms agree'}` : 'Quoted terms come from the linked quotation'}
        actions={differing ? <Badge className="bg-rose-500/10 text-rose-300 ring-rose-400/25"><AlertTriangle className="h-3 w-3" /> {differing} differ</Badge> : <Badge className="bg-emerald-500/10 text-emerald-300 ring-emerald-400/25"><Check className="h-3 w-3" /> All terms agree</Badge>}
        flush
      >
        {!o.agreedVersion || quotation.error ? (
          <div className="px-6 py-4"><EmptyState title="Confirm the accepted quotation version on the order" description="Verification compares the order with its linked quotation. Link one on the order page, then run a verification." action={<Link to={`/orders/${o.id}`}><Button variant="secondary">Open order</Button></Link>} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/[0.04] text-[13px]">
              <thead className="bg-white/[0.02]">
                <tr>
                  <th className="th">Term</th>
                  <th className="th">Quoted</th>
                  <th className="th">Received on order</th>
                  <th className="th">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {terms.map((t) => {
                  const finding = headerDisc(t.key);
                  const empty = !t.quoted && !t.received;
                  return (
                    <tr key={t.key} className={t.same || empty ? '' : 'bg-rose-500/[0.05]'}>
                      <td className="td font-medium text-slate-200">{t.label}</td>
                      <td className={`td ${t.same || empty ? 'text-slate-300' : 'text-slate-300 line-through decoration-rose-400/60'}`}>{t.quoted || <span className="text-slate-600">Not quoted</span>}</td>
                      <td className={`td ${t.same || empty ? 'text-slate-100' : 'font-semibold text-rose-200'}`}>{t.received || <span className="text-slate-600">Not stated</span>}</td>
                      <td className="td">
                        {empty ? <span className="text-[12px] text-slate-600">Not stated on either</span>
                          : t.same ? <span className="inline-flex items-center gap-1 text-[12px] text-emerald-300"><Check className="h-3.5 w-3.5" /> Same</span>
                          : finding ? <button onClick={() => setDrawerId(finding.id)} className="inline-flex items-center gap-1 text-[12px] font-medium text-rose-300 hover:text-rose-200"><AlertTriangle className="h-3.5 w-3.5" /> Differs · view finding</button>
                          : <span className="inline-flex items-center gap-1 text-[12px] font-medium text-rose-300"><AlertTriangle className="h-3.5 w-3.5" /> Differs</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* ── Panel B ── Line comparison */}
      <div className="mt-4">
        <SectionCard
          title="Line comparison"
          subtitle="Each quoted line beside the order line it was matched with. Differences are listed term by term; click a line with findings to open them."
          flush
          actions={<Badge className="bg-white/[0.04] text-slate-400 ring-white/10">{fmtPct(counts.all ? (counts.matched / counts.all) * 100 : 0, 0)} matched</Badge>}
        >
          <Tabs value={tab} onChange={setTab}>
            <Tab id="all" label="All lines" count={counts.all} />
            <Tab id="findings" label="With findings" count={counts.findings} />
            <Tab id="matched" label="Matched" count={counts.matched} />
            <Tab id="attention" label="Needs attention" count={counts.attention} />
          </Tabs>
          {comparison.error ? <div className="p-1"><ErrorState message={comparison.error.message} onRetry={() => void comparison.refetch()} /></div>
            : !rows.length ? (
              <div className="px-6 py-2"><EmptyState title={o.agreedVersion ? 'No lines to compare yet' : 'Link a quotation to compare lines'} description={o.agreedVersion ? 'Run a verification to match the order lines against the quotation.' : 'Verification needs the order to be linked to its quotation.'} action={canWrite && o.agreedVersion ? <Button loading={verify.loading} onClick={() => void verify.run(undefined as never)}><Play className="h-4 w-4" /> Run verification</Button> : undefined} /></div>
            ) : (
              <DataTable
                columns={lineColumns}
                rows={(visible).map((r, i) => ({ ...r, id: r.orderLine?.id ?? String(i) }))}
                dense
                rowClassName={(r) => (discsFor(r).length ? 'cursor-pointer' : '')}
                onRowClick={(r) => { const first = discsFor(r)[0]; if (first) setDrawerId(first.id); }}
                emptyTitle="No lines in this view"
                emptyDescription="Switch back to “All lines” to see every quoted and received line."
              />
            )}
        </SectionCard>
      </div>

      {/* ── Panel C ── Profitability */}
      <div className="mt-4">
        <SectionCard
          title="Profitability"
          subtitle="Quoted position against the position as received"
          actions={<Badge className={statusClass('CALCULATED')}><Scale className="h-3 w-3" /> Calculated</Badge>}
          flush
        >
          {!current ? (
            <EmptyState title="No profitability snapshot yet" description="Running a verification calculates the quoted and current margin for this order." action={canWrite && o.agreedVersion ? <Button loading={verify.loading} onClick={() => void verify.run(undefined as never)}><Play className="h-4 w-4" /> Run verification</Button> : undefined} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-white/[0.04] text-[13px]">
                  <thead className="bg-white/[0.02]">
                    <tr>
                      <th className="th">Metric</th>
                      <th className="th text-right">Quoted (original)</th>
                      <th className="th text-right">As received (current)</th>
                      <th className="th text-right">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {profitRows.map((r) => {
                      const d = delta(r.original, r.current);
                      return (
                        <tr key={r.key}>
                          <td className="td font-medium text-slate-200">{r.label}</td>
                          <td className="td text-right tabular text-slate-300">{money(r.original)}</td>
                          <td className="td text-right tabular text-slate-100">{money(r.current)}</td>
                          <td className={`td text-right tabular ${d == null || Number(d) === 0 ? 'text-slate-600' : Number(d) > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {d == null || Number(d) === 0 ? '—' : `${Number(d) > 0 ? '+' : '−'}${fmtMoney(Math.abs(Number(d)), current.currency)}`}
                          </td>
                        </tr>
                      );
                    })}
                    <tr>
                      <td className="td font-medium text-slate-200">Gross margin</td>
                      <td className="td text-right tabular text-slate-300">{fmtPct(original?.marginOriginalPct ?? current.marginOriginalPct, 2)}</td>
                      <td className="td text-right tabular text-slate-100">{fmtPct(current.marginCurrentPct, 2)}</td>
                      <td className={`td text-right tabular ${Number(current.marginDeteriorationPts) > 0 ? 'font-semibold text-rose-300' : 'text-slate-600'}`}>
                        {Number(current.marginDeteriorationPts) > 0 ? `−${fmtNum(current.marginDeteriorationPts, 2)} pts` : '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="td font-medium text-slate-200">Recoverable charges</td>
                      <td className="td text-right tabular text-slate-600">—</td>
                      <td className="td text-right tabular text-slate-100">{money(current.recoverableCharges)}</td>
                      <td className="td text-right text-[12px] text-slate-500">Not yet recovered</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-6 py-3">
                <p className="text-[12px] leading-relaxed text-slate-500">
                  Margin deterioration <span className="font-semibold text-slate-200">{fmtNum(current.marginDeteriorationPts, 2)} points</span> · snapshot {current.snapshotType.toLowerCase()} · {fmtDateTime(current.createdAt)} · {current.currency}.
                  Figures are calculated from quoted and received values — not estimates. Derived findings (for example margin below target) are never added to exposure.
                </p>
                <HelpTip summary="How this is calculated">
                  <p className="text-[12px] leading-relaxed text-slate-400">Original uses the quotation's revenue and expected cost; current uses the order as received with approved corrections applied. Gross margin = gross profit ÷ revenue. The deterioration is the difference in percentage points.</p>
                </HelpTip>
              </div>
            </>
          )}
        </SectionCard>
      </div>

      <DiscrepancyDrawer id={drawerId} onClose={() => setDrawerId(null)} />
    </div>
  );
}
