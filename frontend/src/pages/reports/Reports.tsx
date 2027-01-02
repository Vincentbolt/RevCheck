import { profileFor } from '../../lib/industries';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, CalendarClock, Download, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { Button, PageHeader, SectionCard, Select, Field, Input, Modal, ErrorState, LoadingBlock, EmptyState } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../stores/auth';
import { fmtMoney, fmtNum, humanize } from '../../lib/format';

interface Definition { code: string; name: string; description: string; group: string }
interface Report { code: string; name: string; columns: string[]; rows: Array<Record<string, unknown>> }
interface Scheduled { id: string; reportCode: string; name: string; format: string; frequency: string; recipients?: string[]; active?: boolean; lastRunAt?: string; createdAt: string }
interface Customer { id: string; name: string }

const isMoney = (k: string) => /amount|exposure|revenue|cost|profit|price|total|spend|benefit|impact|value|recovered/i.test(k);
const isPct = (k: string) => /pct|percent|rate|margin/i.test(k);

export default function Reports() {
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? 'INR';
  const canExport = user?.permissions?.includes('*') || user?.permissions?.includes('reports:export');
  const focus = profileFor(user?.organization?.industry);
  const [code, setCode] = useState(new URLSearchParams(location.search).get('view') === focus.report ? focus.report : 'executive-summary');
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 90); return d.toISOString().slice(0, 10); });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [customer, setCustomerId] = useState('');
  const allTime = ['executive-summary','subscription-roi'].includes(code);
  const byCustomer = !allTime && !['ai-accuracy','approval-turnaround','audit-history'].includes(code);
  const customerId = byCustomer ? customer : '';
  const [schedule, setSchedule] = useState<{ open: boolean; name: string; format: string; frequency: string; recipients: string }>({ open: false, name: '', format: 'pdf', frequency: 'MONTHLY', recipients: '' });

  const defs = useQuery({ queryKey: ['reports'], queryFn: () => api.get<Definition[]>('/reports') });
  const report = useQuery({ queryKey: ['report', code, from, to, customerId], queryFn: () => api.get<Report>(`/reports/${code}`, { from: allTime ? '' : from, to: allTime ? '' : to, customerId: customerId || undefined }) });
  const scheduled = useQuery({ queryKey: ['reports', 'scheduled'], queryFn: () => api.get<Scheduled[]>('/reports/scheduled') });
  const customers = useQuery({ queryKey: ['customers', 'options'], queryFn: () => api.get<Customer[]>('/customers', { pageSize: 100 }) });
  const scheduleAct = useAction(async (body: unknown) => api.post('/reports/scheduled', body), { success: 'Report scheduled', invalidate: ['reports'] });
  const removeScheduled = useAction(async (id: string) => api.del(`/reports/scheduled/${id}`), { success: 'Schedule removed', invalidate: ['reports'] });
  const groups = useMemo(() => Array.from(new Set((defs.data?.data ?? []).map((d) => d.group))), [defs.data]);
  const exportReport = (format: 'csv' | 'xlsx' | 'pdf') => api.download(`/reports/${code}/export?format=${format}&from=${allTime ? '' : from}&to=${allTime ? '' : to}${customerId ? `&customerId=${customerId}` : ''}`, `${code}-${from}-to-${to}.${format}`);

  const fmtCell = (k: string, v: unknown) => {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'number' || (typeof v === 'string' && !Number.isNaN(Number(v)) && v.trim() !== '' && /^-?\d+(\.\d+)?$/.test(v))) {
      const n = Number(v);
      if (isPct(k)) return `${fmtNum(n, 2)}%`;
      if (isMoney(k)) return fmtMoney(n, currency);
      return fmtNum(n, Number.isInteger(n) ? 0 : 2);
    }
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    if (typeof v === 'object') return JSON.stringify(v);
    return humanize(String(v));
  };

  const r = report.data?.data;

  return (
    <div>
      <PageHeader title="Reports" subtitle="Eighteen standard reports on orders, exposure, profitability, changes, recovery, productivity and audit history. Every figure is calculated from your records." actions={canExport && r && r.rows.length > 0 ? (
        <>
          <Button variant="secondary" onClick={() => void exportReport('csv')}><Download className="h-4 w-4" /> CSV</Button>
          <Button variant="secondary" onClick={() => void exportReport('xlsx')}><Download className="h-4 w-4" /> Excel</Button>
          <Button onClick={() => void exportReport('pdf')}><Download className="h-4 w-4" /> PDF</Button>
          <Button variant="secondary" onClick={() => setSchedule({ ...schedule, open: true, name: `${r.name} — ${schedule.frequency.toLowerCase()}` })}><CalendarClock className="h-4 w-4" /> Schedule</Button>
        </>
      ) : undefined} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="space-y-4">
          {groups.map((g) => (
            <SectionCard key={g} title={g}>
              <ul className="-mx-2 space-y-0.5">
                {(defs.data?.data ?? []).filter((d) => d.group === g).map((d) => (
                  <li key={d.code}><button onClick={() => setCode(d.code)} className={`flex w-full items-center gap-2 px-2 py-1.5 text-left text-[12.5px] transition hover:bg-white/[0.04] ${code === d.code ? 'bg-white/[0.06] text-af-ink' : 'text-slate-400 hover:text-slate-200'}`}><BarChart3 className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 flex-1 truncate">{d.name}</span></button></li>
                ))}
              </ul>
            </SectionCard>
          ))}
        </div>
        <div className="space-y-4 lg:col-span-3">
          <div className="card flex flex-wrap items-end gap-3 p-4">
            {allTime ? <p className="text-sm text-slate-300">Organization totals · All time</p> : <>
            <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            </>}
            {byCustomer && <Field label="Customer"><Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="min-w-[180px]"><option value="">All customers</option>{(customers.data?.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
            <p className="ml-auto text-[11.5px] text-slate-500">{r ? `${r.rows.length} row(s)` : ''}</p>
          </div>
          <SectionCard title={r?.name ?? 'Report'} subtitle={(defs.data?.data ?? []).find((d) => d.code === code)?.description}>
            {report.isLoading ? <LoadingBlock /> : report.error ? <ErrorState message={report.error.message} onRetry={() => void report.refetch()} /> : !r?.rows.length ? <EmptyState title="No data in this period" description="Widen the date range or choose another report." /> : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-white/[0.05] text-[12.5px]">
                  <thead className="bg-white/[0.02]"><tr>{r.columns.map((c) => <th key={c} className="th whitespace-nowrap">{c.replace(/_/g, ' ')}</th>)}</tr></thead>
                  <tbody className="divide-y divide-white/[0.04]">{r.rows.slice(0, 500).map((row, i) => <tr key={i} className="hover:bg-white/[0.03]">{r.columns.map((c) => <td key={c} className="td whitespace-nowrap">{fmtCell(c, row[c])}</td>)}</tr>)}</tbody>
                </table>
                {r.rows.length > 500 && <p className="px-4 py-2 text-[11.5px] text-slate-500">Showing the first 500 rows; export for the complete set.</p>}
              </div>
            )}
          </SectionCard>
          <SectionCard title="Scheduled reports" subtitle="Generated and emailed by the daily job (requires SMTP to be configured)" actions={<span className="text-[11.5px] text-slate-500">{scheduled.data?.data.length ?? 0} schedule(s)</span>} flush>
            {scheduled.data?.data.length ? <ul className="divide-y divide-white/[0.04]">{scheduled.data.data.map((s) => <li key={s.id} className="flex items-center gap-3 px-4 py-3 text-[12.5px]"><div className="min-w-0 flex-1"><p className="truncate text-slate-100">{s.name}</p><p className="text-[11.5px] text-slate-500">{s.reportCode} · {s.format.toUpperCase()} · {humanize(s.frequency)} · {(s.recipients ?? []).join(', ') || 'owner only'}</p></div><Button variant="ghost" size="sm" onClick={() => void removeScheduled.run(s.id)}><Trash2 className="h-3.5 w-3.5" /></Button></li>)}</ul> : <p className="px-4 py-5 text-[12.5px] text-slate-500">No scheduled reports.</p>}
          </SectionCard>
        </div>
      </div>
      <Modal open={schedule.open} onClose={() => setSchedule({ ...schedule, open: false })} title="Schedule this report" size="sm" footer={<><Button variant="secondary" onClick={() => setSchedule({ ...schedule, open: false })}>Cancel</Button><Button loading={scheduleAct.loading} disabled={!schedule.name || !schedule.recipients} onClick={async () => { const ok = await scheduleAct.run({ reportCode: code, name: schedule.name, format: schedule.format, frequency: schedule.frequency, recipients: schedule.recipients.split(',').map((x) => x.trim()).filter(Boolean) }); if (ok) setSchedule({ ...schedule, open: false }); }}>Schedule</Button></>}>
        <div className="space-y-3">
          <Field label="Name" required><Input value={schedule.name} onChange={(e) => setSchedule({ ...schedule, name: e.target.value })} /></Field>
          <Field label="Format"><Select value={schedule.format} onChange={(e) => setSchedule({ ...schedule, format: e.target.value })}><option value="pdf">PDF</option><option value="xlsx">Excel</option><option value="csv">CSV</option></Select></Field>
          <Field label="Frequency"><Select value={schedule.frequency} onChange={(e) => setSchedule({ ...schedule, frequency: e.target.value })}>{['DAILY', 'WEEKLY', 'MONTHLY'].map((f) => <option key={f} value={f}>{humanize(f)}</option>)}</Select></Field>
          <Field label="Recipients" required hint="Comma-separated email addresses"><Input value={schedule.recipients} onChange={(e) => setSchedule({ ...schedule, recipients: e.target.value })} placeholder="finance@company.com, ops@company.com" /></Field>
        </div>
      </Modal>
    </div>
  );
}
