import { usePlanUsage } from '../hooks/usePlanUsage';
import { profileFor } from '../lib/industries';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, Check, CheckCircle2, ClipboardCheck, FileUp, Rocket, ShoppingCart, Users, Workflow, type LucideIcon } from 'lucide-react';
import { api, type Meta } from '../api/client';
import { useAuth } from '../stores/auth';
import { Badge, Button, ErrorState, PageHeader, ProgressBar } from '../components/ui';
import { fmtDate } from '../lib/format';

// ─── Types (verified against live responses) ─────────────────────────────────

interface Organization { id: string; name: string; industry: string; currency: string; defaultProfitMarginPct?: number | string | null; onboardingStep: string; onboardingCompletedAt?: string }
interface Member { id: string }
interface Invitation { acceptedAt?: string; expiresAt: string }
interface BusinessRule { id: string; active: boolean }
interface ApprovalPolicy { id: string; active: boolean }
interface Envelope<T> { data: T; meta?: Meta }

type StepStatus = 'loading' | 'done' | 'pending' | 'error';
interface Step {
  id: string; title: string; description: string; to: string; icon: LucideIcon;
  status: StepStatus; detail: string; error: string | null; refetch: () => void;
}

/** Wraps one endpoint and derives a step's completion from its real response. */
function useCheck<T>(key: string, path: string, params: Record<string, number> | undefined, isDone: (res: Envelope<T>) => boolean, detail: (res: Envelope<T>) => string, enabled = true) {
  const q = useQuery({ queryKey: ['onboarding', key], queryFn: () => api.get<T>(path, params), enabled });
  const status: StepStatus = q.error ? 'error' : !q.data ? 'loading' : isDone(q.data) ? 'done' : 'pending';
  return { status, detail: q.data ? detail(q.data) : '', data: q.data?.data, refetch: () => void q.refetch(), error: q.error?.message ?? null };
}

const isPendingInvite = (i: Invitation) => !i.acceptedAt && new Date(i.expiresAt).getTime() > Date.now();

export default function Onboarding() {
  const { user } = useAuth();
  const usage = usePlanUsage();
  const noOrg = Boolean(user?.isPlatformAdmin && !user?.organizationId);

  const profile = useCheck<Organization>('profile', '/organization', undefined,
    (o) => Boolean(o.data.industry && o.data.currency && o.data.defaultProfitMarginPct !== null && o.data.defaultProfitMarginPct !== undefined),
    (o) => `${profileFor(o.data.industry).name} · ${o.data.currency} · ${o.data.defaultProfitMarginPct ?? '—'}% target margin`, !noOrg);
  const members = useQuery({ queryKey: ['users'], queryFn: () => api.get<Member[]>('/users'), enabled: !noOrg });
  const invitations = useQuery({ queryKey: ['invitations'], queryFn: () => api.get<Invitation[]>('/invitations'), enabled: !noOrg });
  const rules = useCheck<BusinessRule[]>('rules', '/business-rules', undefined, (r) => r.data.some((x) => x.active), (r) => `${r.data.filter((x) => x.active).length} of ${r.data.length} rules active`, !noOrg);
  const documents = useCheck<unknown[]>('documents', '/documents', { pageSize: 1 }, (d) => (d.meta?.total ?? 0) > 0, (d) => `${d.meta?.total ?? 0} document${d.meta?.total === 1 ? '' : 's'} uploaded`, !noOrg);
  const orders = useCheck<unknown[]>('orders', '/orders', { pageSize: 1 }, (d) => (d.meta?.total ?? 0) > 0, (d) => `${d.meta?.total ?? 0} order${d.meta?.total === 1 ? '' : 's'} created`, !noOrg);
  const policies = useCheck<ApprovalPolicy[]>('policies', '/approvals/policies', undefined, (p) => p.data.some((x) => x.active), (p) => `${p.data.filter((x) => x.active).length} of ${p.data.length} policies active`, !noOrg);

  const pendingInvites = invitations.data?.data.filter(isPendingInvite).length ?? 0;
  const teamStatus: StepStatus = members.error || invitations.error ? 'error' : !members.data || !invitations.data ? 'loading' : members.data.data.length > 1 || pendingInvites > 0 ? 'done' : 'pending';
  const teamDetail = members.data && invitations.data
    ? `${members.data.data.length} member${members.data.data.length === 1 ? '' : 's'}${pendingInvites ? ` · ${pendingInvites} invitation${pendingInvites === 1 ? '' : 's'} pending` : ''}` : '';

  const checklist: Step[] = [
    { id: 'profile', title: 'Complete your organisation profile', description: 'Industry, reporting currency and a target profit margin calibrate verification and reports.', to: '/settings', icon: Building2, status: profile.status, detail: profile.detail, error: profile.error, refetch: profile.refetch },
    { id: 'team', title: 'Invite your team', description: 'Add colleagues or send invitations so approvals can be routed to the right roles.', to: '/settings/team', icon: Users, status: teamStatus, detail: teamDetail, error: members.error?.message ?? invitations.error?.message ?? null, refetch: () => { void members.refetch(); void invitations.refetch(); } },
    { id: 'rules', title: 'Review your business rules', description: 'Confirm which differences between a purchase order and its quotation become findings, and how severe they are.', to: '/settings/rules', icon: Workflow, ...rules },
    { id: 'documents', title: 'Upload your first document', description: 'A quotation, purchase order or invoice — extracted with source evidence.', to: '/documents?upload=1', icon: FileUp, ...documents },
    { id: 'orders', title: 'Create your first purchase order', description: 'Receive an order and compare it against the approved quotation to see RevCheck in action.', to: '/orders/new', icon: ShoppingCart, ...orders },
    { id: 'policies', title: 'Set an approval policy', description: 'Decide which changes need sign-off, by which role, and within what SLA.', to: '/approvals', icon: ClipboardCheck, ...policies },
  ];

  const steps = checklist.filter(step => step.id !== 'policies' || usage?.features?.includes('APPROVALS'));
  const done = steps.filter((s) => s.status === 'done').length;
  const pct = Math.round((done / steps.length) * 100);
  const completedAt = profile.data?.onboardingCompletedAt;
  const completed = Boolean(completedAt || user?.organization?.onboardingCompleted);
  const orgName = user?.organization?.name;

  return (
    <div>
      <PageHeader
        title={profileFor(user?.organization?.industry).name + " setup"}
        subtitle={`${steps.length} short steps to make ${orgName ?? 'your organisation'} productive. Each one is checked against your live data.`}
        actions={completed ? <Link to="/dashboard"><Button>Go to dashboard <ArrowRight className="h-4 w-4" /></Button></Link> : undefined}
      />

      {noOrg ? (
        <ErrorState message="This account is not a member of an organisation, so there is nothing to set up yet." />
      ) : (
        <>
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                {completed && <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-emerald-700/[0.25]"><CheckCircle2 className="h-5 w-5 text-emerald-300" /></div>}
                <div>
                  <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{completed ? 'Onboarding marked complete' : 'Overall progress'}</p>
                  <p className="mt-1 text-[20px] font-semibold tracking-[-0.01em] text-slate-50">{done} of {steps.length} steps complete</p>
                  <p className="mt-0.5 text-[12.5px] text-slate-500">{completed ? `Recorded on ${fmtDate(completedAt)}. Any steps still open below are optional — you can revisit them at any time.` : 'Work through the steps in any order; your progress is saved as you go.'}</p>
                </div>
              </div>
              <div className="w-full sm:w-72"><ProgressBar value={pct} tone={pct === 100 ? 'success' : 'brand'} label={`${pct}%`} /></div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {steps.map((s, idx) => {
              const Icon = s.icon;
              return (
                <div key={s.id} className={`card flex items-start gap-4 p-4 ${s.status === 'pending' ? 'border-brand-500/40' : ''} ${s.status === 'done' ? 'opacity-80' : ''}`}>
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center ${s.status === 'done' ? 'bg-emerald-700/[0.25]' : s.status === 'error' ? 'bg-rose-700/[0.2]' : 'bg-white/[0.04]'}`}>
                    {s.status === 'done' ? <Check className="h-4 w-4 text-emerald-300" /> : <Icon className={`h-4 w-4 ${s.status === 'pending' ? 'text-brand-300' : 'text-slate-500'}`} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13.5px] font-semibold text-slate-100"><span className="mr-1.5 font-mono text-[11px] text-slate-500">{String(idx + 1).padStart(2, '0')}</span>{s.title}</p>
                      {s.status === 'done' && <Badge className="bg-emerald-500/10 text-emerald-300 ring-emerald-400/25">Done</Badge>}
                      {s.status === 'pending' && <Badge className="bg-amber-500/10 text-amber-300 ring-amber-400/25">Pending</Badge>}
                      {s.status === 'error' && <Badge className="bg-rose-500/10 text-rose-300 ring-rose-400/25">Could not check</Badge>}
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">{s.description}</p>
                    {s.detail && s.status !== 'error' && <p className="mt-1.5 text-[12px] text-slate-400">{s.detail}</p>}
                    {s.status === 'error' && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-rose-300">
                        <span>{s.error ?? 'This step could not be verified.'}</span>
                        <Button size="sm" variant="ghost" onClick={s.refetch}>Try again</Button>
                      </div>
                    )}
                  </div>
                  <Link to={s.to} className={`inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium ${s.status === 'done' ? 'text-slate-400 hover:text-slate-200' : 'text-brand-300 hover:text-brand-200'}`}>
                    {s.status === 'done' ? 'Manage' : 'Open'} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>

          <p className="mt-4 flex items-center gap-2 text-[11.5px] text-slate-600"><Rocket className="h-3.5 w-3.5" />Completion is read from your live records each time you open this page — nothing is marked done manually.</p>
        </>
      )}
    </div>
  );
}
