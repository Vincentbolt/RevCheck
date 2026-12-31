import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Bell, CheckSquare, ClipboardList, GitPullRequestArrow, Inbox } from 'lucide-react';
import { api } from '../api/client';
import { PageHeader, SectionCard, StatCard, StatusBadge, SeverityBadge, EmptyState, SkeletonCards, ErrorState } from '../components/ui';
import { useAuth } from '../stores/auth';
import { fmtAgo, fmtDate, humanize, titleCaseRole } from '../lib/format';

interface Task { id: string; entityType: string; entityId: string; entityLabel: string; status: string; role: string; dueAt?: string; createdAt: string }
interface Discrepancy { id: string; number: string; title: string; severity: string; status: string; fieldName: string; dueDate?: string; purchaseOrderId?: string }
interface Order { id: string; number: string; status: string; verificationStatus: string; riskLevel?: string | null; customerId: string }
interface ChangeRequest { id: string; number: string; title: string; status: string; createdAt: string }
interface Notification { id: string; title: string; message: string; link?: string; createdAt: string; readAt?: string | null }

export default function Workspace() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tasks = useQuery({ queryKey: ['approvals', 'tasks'], queryFn: () => api.get<Task[]>('/approvals/tasks') });
  const assigned = useQuery({ queryKey: ['discrepancies', 'mine'], queryFn: () => api.get<Discrepancy[]>('/discrepancies', { status: 'OPEN', mine: true, pageSize: 8 }) });
  const pendingOrders = useQuery({ queryKey: ['orders', 'pending-verification'], queryFn: () => api.get<Order[]>('/orders', { verification: 'PENDING', pageSize: 8 }) });
  const changes = useQuery({ queryKey: ['change-requests', 'open'], queryFn: () => api.get<ChangeRequest[]>('/change-requests', { status: 'CUSTOMER_APPROVAL_PENDING', pageSize: 5 }) });
  const notifications = useQuery({ queryKey: ['notifications', 'recent'], queryFn: () => api.get<Notification[]>('/notifications', { pageSize: 6 }) });
  const openTasks = (tasks.data?.data ?? []).filter((t) => t.status === 'PENDING' || t.status === 'ESCALATED');

  return (
    <div>
      <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user?.name.split(' ')[0] ?? ''}`} subtitle={`${titleCaseRole(user?.role ?? '')} · ${user?.organization?.name ?? ''} · here is what needs your attention.`} />
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Approvals for you" value={tasks.error ? '—' : openTasks.length} sub={tasks.isLoading ? 'Loading…' : 'Pending or escalated'} icon={<CheckSquare className="h-4 w-4" />} onClick={() => navigate('/approvals')} loading={tasks.isLoading} />
        <StatCard label="Findings assigned to you" onClick={() => navigate('/discrepancies')} value={assigned.error ? '—' : assigned.data?.meta?.total ?? assigned.data?.data.length ?? 0} sub="Open discrepancies" tone={(assigned.data?.data.length ?? 0) > 0 ? 'warning' : 'default'} icon={<AlertTriangle className="h-4 w-4" />} loading={assigned.isLoading} />
        <StatCard label="Orders to verify" onClick={() => navigate('/orders?verification=PENDING')} value={pendingOrders.error ? '—' : pendingOrders.data?.meta?.total ?? pendingOrders.data?.data.length ?? 0} sub="Awaiting verification" icon={<ClipboardList className="h-4 w-4" />} loading={pendingOrders.isLoading} />
        <StatCard label="Changes awaiting customer" onClick={() => navigate('/change-requests?status=CUSTOMER_APPROVAL_PENDING')} value={changes.error ? '—' : changes.data?.meta?.total ?? changes.data?.data.length ?? 0} sub="Customer approval pending" icon={<GitPullRequestArrow className="h-4 w-4" />} loading={changes.isLoading} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
        <SectionCard title="Your approval tasks" actions={<Link to="/approvals" className="text-[12px] font-medium text-brand-300 hover:text-brand-200">Open approval centre</Link>} flush>
          {tasks.error ? <ErrorState message={tasks.error.message} /> : !openTasks.length ? <EmptyState title="Nothing to approve" description="Tasks routed to your role will appear here." icon={<Inbox className="h-5 w-5" />} /> : (
            <ul className="divide-y divide-white/[0.04]">{openTasks.map((t) => <li key={t.id}><Link to="/approvals" className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium text-slate-100">{t.entityLabel}</p><p className="text-[11.5px] text-slate-500">{humanize(t.entityType)} · step role {titleCaseRole(t.role)} · due {fmtDate(t.dueAt)}</p></div><StatusBadge status={t.status} /><ArrowRight className="h-4 w-4 text-slate-600" /></Link></li>)}</ul>
          )}
        </SectionCard>
        <SectionCard title="Findings assigned to you" actions={<Link to="/discrepancies" className="text-[12px] font-medium text-brand-300 hover:text-brand-200">All discrepancies</Link>} flush>
          {assigned.error ? <ErrorState message={assigned.error.message} /> : !assigned.data?.data.length ? <EmptyState title="No open findings assigned" description="Assigned discrepancies appear here." icon={<AlertTriangle className="h-5 w-5" />} /> : (
            <ul className="divide-y divide-white/[0.04]">{assigned.data.data.map((d) => <li key={d.id}><Link to={`/discrepancies?open=${d.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"><SeverityBadge severity={d.severity} /><div className="min-w-0 flex-1"><p className="truncate text-[13px] text-slate-100">{d.title}</p><p className="text-[11.5px] text-slate-500">{d.number} · {humanize(d.fieldName)}</p></div><ArrowRight className="h-4 w-4 text-slate-600" /></Link></li>)}</ul>
          )}
        </SectionCard>
        <SectionCard title="Orders awaiting verification" actions={<Link to="/orders?verification=PENDING" className="text-[12px] font-medium text-brand-300 hover:text-brand-200">View all</Link>} flush>
          {pendingOrders.error ? <ErrorState message={pendingOrders.error.message} /> : pendingOrders.isLoading ? <SkeletonCards count={1}/> : !pendingOrders.data?.data.length ? <p className="px-4 py-6 text-[12.5px] text-slate-500">All received orders have been verified.</p> : <ul className="divide-y divide-white/[0.04]">{pendingOrders.data.data.map((o) => <li key={o.id}><Link to={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"><span className="font-mono text-[12.5px] text-slate-100">{o.number}</span><StatusBadge status={o.status} />{o.riskLevel && o.riskLevel !== 'NONE' && <SeverityBadge severity={o.riskLevel} />}<ArrowRight className="ml-auto h-4 w-4 text-slate-600" /></Link></li>)}</ul>}
        </SectionCard>
        <SectionCard title="Recent notifications" actions={<Link to="/notifications" className="text-[12px] font-medium text-brand-300 hover:text-brand-200">All notifications</Link>} flush>
          {notifications.data?.data.length ? <ul className="divide-y divide-white/[0.04]">{notifications.data.data.map((n) => <li key={n.id}>{n.link?.startsWith('/') ? <Link to={n.link} className="flex items-start gap-3 px-4 py-3 transition hover:bg-white/[0.03]"><Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" /><div className="min-w-0 flex-1"><p className="truncate text-[13px] text-slate-100">{n.title}</p><p className="truncate text-[11.5px] text-slate-500">{n.message}</p></div><span className="text-[11px] text-slate-600">{fmtAgo(n.createdAt)}</span></Link> : <div className="flex items-start gap-3 px-4 py-3"><Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" /><div className="min-w-0 flex-1"><p className="truncate text-[13px] text-slate-100">{n.title}</p><p className="truncate text-[11.5px] text-slate-500">{n.message}</p></div></div>}</li>)}</ul> : <p className="px-4 py-6 text-[12.5px] text-slate-500">No notifications yet.</p>}
        </SectionCard>
      </div>
      {tasks.isLoading && <div className="mt-4"><SkeletonCards count={2} /></div>}
    </div>
  );
}
