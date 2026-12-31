import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, CheckCheck, CheckSquare, ChevronLeft, ChevronRight, CreditCard, FileSearch, GitPullRequestArrow, Inbox, type LucideIcon } from 'lucide-react';
import { api } from '../api/client';
import { useList } from '../hooks/useList';
import { useAction } from '../hooks/useAction';
import { Badge, Button, ErrorState, LoadingBlock, PageHeader, useRefetchOnFocus } from '../components/ui';
import { fmtAgo, fmtDateTime, humanize } from '../lib/format';

// ─── Types (verified against OrganizationController + live responses) ─────────

interface Notification { id: string; type: string; title: string; message: string; link?: string | null; createdAt: string; readAt?: string | null }

const ICONS: Record<string, LucideIcon> = {
  APPROVAL_ASSIGNED: CheckSquare, APPROVAL_ESCALATED: CheckSquare, APPROVAL_REQUESTED: CheckSquare,
  CHANGE_APPROVED: GitPullRequestArrow, CHANGE_PAID: GitPullRequestArrow, CHANGE_REQUESTED: GitPullRequestArrow,
  DISCREPANCY_ASSIGNED: AlertTriangle, DISCREPANCY_ESCALATED: AlertTriangle,
  VERIFICATION_COMPLETED: FileSearch, SUBSCRIPTION_CHANGED: CreditCard, TRIAL_EXPIRED: CreditCard,
};
const iconFor = (type: string) => ICONS[type] ?? Bell;

export default function Notifications() {
  const navigate = useNavigate();
  const list = useList<Notification>('/notifications', {}, 50);
  const rows = list.rows ?? [];
  const unread = rows.filter((n) => !n.readAt).length;

  const markRead = useAction((n: Notification) => api.post<null>(`/notifications/${n.id}/read`, {}), { invalidate: ['notifications'] });
  const markAll = useAction(() => api.post<{ marked: number }>('/notifications/read-all', {}), {
    success: (r) => (r.marked > 0 ? `${r.marked} notification${r.marked === 1 ? '' : 's'} marked as read.` : 'You have no unread notifications.'), invalidate: ['notifications'],
  });

  // The layout polls the unread badge; refresh the list when the user returns to the tab as well.
  useRefetchOnFocus(() => void list.refetch());

  const open = (n: Notification) => {
    if (!n.readAt) void markRead.run(n);
    if (n.link && n.link.startsWith('/')) navigate(n.link);
  };

  const Pagination = (
    <div className="flex items-center justify-between border-t border-white/[0.06] bg-white/[0.015] px-4 py-2.5">
      <p className="text-[12px] text-slate-500">
        {list.meta ? <>Page <span className="font-semibold text-slate-300">{list.meta.page}</span> of {list.meta.totalPages} · {list.meta.total.toLocaleString('en-IN')} notification{list.meta.total === 1 ? '' : 's'}</> : 'Loading…'}
      </p>
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="sm" disabled={(list.meta?.page ?? 1) <= 1} onClick={() => list.setPage((list.meta?.page ?? 1) - 1)}><ChevronLeft className="h-3.5 w-3.5" /> Prev</Button>
        <Button variant="secondary" size="sm" disabled={(list.meta?.page ?? 1) >= (list.meta?.totalPages ?? 1)} onClick={() => list.setPage((list.meta?.page ?? 1) + 1)}>Next <ChevronRight className="h-3.5 w-3.5" /></Button>
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Verification results, approvals and account updates that concern you. Click a notification to open the record it refers to."
        meta={<Badge className={`${unread > 0 ? 'bg-brand-500/15 text-brand-300 ring-brand-400/30' : 'bg-white/[0.04] text-slate-400 ring-white/10'}`}>{unread > 0 ? `${unread} unread on this page` : 'All read on this page'}</Badge>}
        actions={<Button variant="secondary" onClick={() => void markAll.run(undefined)} loading={markAll.loading} disabled={unread === 0}><CheckCheck className="h-4 w-4" />Mark all as read</Button>}
      />

      {list.error ? <ErrorState message={list.error} onRetry={() => void list.refetch()} /> : !list.rows ? <LoadingBlock label="Loading notifications…" /> : rows.length === 0 ? (
        <div className="card">
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 bg-white/[0.03] p-3.5 text-slate-500 ring-1 ring-white/[0.08]"><Inbox className="h-6 w-6" /></div>
            <p className="text-[14px] font-semibold text-slate-200">No notifications yet</p>
            <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-slate-500">You will be notified here when a verification finishes, an approval needs your decision or your subscription changes.</p>
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-white/[0.04]">
            {rows.map((n) => {
              const Icon = iconFor(n.type);
              const isUnread = !n.readAt;
              const linked = Boolean(n.link && n.link.startsWith('/'));
              return (
                <li key={n.id} className={`relative transition ${isUnread ? 'bg-brand-950/20' : ''}`}>
                  <button type="button" onClick={() => open(n)} className={`flex w-full items-start gap-3.5 px-4 py-3.5 text-left transition hover:bg-white/[0.03] ${linked ? 'cursor-pointer' : 'cursor-default'}`}>
                    {isUnread && <span className="absolute left-0 top-0 h-full w-[3px] bg-brand-500" aria-hidden="true" />}
                    <span className={`mt-0.5 shrink-0 p-2 ${isUnread ? 'bg-brand-600/20 text-brand-200' : 'bg-white/[0.03] text-slate-500'}`}><Icon className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={`text-[13.5px] ${isUnread ? 'font-semibold text-slate-50' : 'font-medium text-slate-200'}`}>{n.title}</span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">{humanize(n.type)}</span>
                      </span>
                      <span className={`mt-0.5 block whitespace-normal text-[12.5px] leading-relaxed ${isUnread ? 'text-slate-300' : 'text-slate-500'}`}>{n.message}</span>
                      <span className="mt-1 flex items-center gap-2 text-[11.5px] text-slate-600">
                        <time dateTime={n.createdAt} title={fmtDateTime(n.createdAt)}>{fmtAgo(n.createdAt)}</time>
                        {isUnread ? <span className="text-brand-300">Unread</span> : <span>Read {n.readAt ? fmtAgo(n.readAt) : ''}</span>}
                      </span>
                    </span>
                    {linked ? (
                      <span className="mt-1.5 inline-flex shrink-0 items-center text-[12px] font-medium text-brand-300">Open<ChevronRight className="ml-0.5 h-3.5 w-3.5" /></span>
                    ) : isUnread ? (
                      <span className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="ghost" onClick={() => void markRead.run(n)} loading={markRead.loading}>Mark read</Button>
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {Pagination}
        </div>
      )}
    </div>
  );
}
