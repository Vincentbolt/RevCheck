import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, X, Plus, Trash2, Clock, ArrowRightLeft } from 'lucide-react';
import { api } from '../../api/client';
import { Button, PageHeader, SectionCard, StatusBadge, Tabs, Tab, Modal, Field, Input, Select, Textarea, ErrorState, LoadingBlock, EmptyState } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { can, useAuth } from '../../stores/auth';
import { fmtDateTime, fmtMoney, humanize, titleCaseRole } from '../../lib/format';

interface Task { id: string; entityType: string; entityId: string; entityLabel: string; amount: number | null; stepIndex: number; totalSteps: number; status: string; role: string; dueAt?: string; createdAt: string; flowId: string }
interface Flow { id: string; entityType: string; entityId: string; entityLabel: string; amount: number | null; status: string; currentStep: number; createdAt: string; tasks: Array<{ id: string; role: string; status: string; stepIndex: number; dueAt?: string; assignedTo?: string | null }>; comments: Array<{ id?: string; comment?: string; authorName?: string; createdAt?: string }> }
interface Policy { id: string; name: string; entityType: string; conditionField?: string; conditionOp?: string; conditionValue?: number | string | null; conditionText?: string; steps: Array<{ role: string; slaHours: number; parallel?: boolean }>; active: boolean }
interface Member { status: string; id: string; name: string; email: string; role: string }
interface Delegation { id: string; fromUserId: string; toUserId: string; toUserName?: string; fromUserName?: string; startAt: string; endAt: string }

const ENTITY_LINK: Record<string, (id: string) => string> = { ORDER: (id) => `/orders/${id}`, QUOTATION: (id) => `/quotations/${id}`, CHANGE_REQUEST: (id) => `/change-requests/${id}` };
const ROLES = ['OWNER', 'ADMIN', 'SALES_MANAGER', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'QUALITY_ENGINEER', 'FINANCE_MANAGER', 'PROCUREMENT_MANAGER', 'REVIEWER', 'AUDITOR'];

export default function Approvals() {
  const { user } = useAuth();
  const isAdmin = user?.permissions?.includes('*') || user?.role === 'OWNER' || user?.role === 'ADMIN';
  const [tab, setTab] = useState('tasks');
  const [decision, setDecision] = useState<{ task: Task; approve: boolean } | null>(null);
  const [comment, setComment] = useState('');
  const [policyOpen, setPolicyOpen] = useState<Partial<Policy> | null>(null);
  const [delegationOpen, setDelegationOpen] = useState(false);
  const [delegation, setDelegation] = useState({ toUserId: '', startAt: '', endAt: '' });
  const [flowComment, setFlowComment] = useState<Record<string, string>>({});

  const tasks = useQuery({ queryKey: ['approvals', 'tasks'], queryFn: () => api.get<Task[]>('/approvals/tasks') });
  const flows = useQuery({ queryKey: ['approvals', 'flows'], queryFn: () => api.get<Flow[]>('/approvals/flows') });
  const policies = useQuery({ queryKey: ['approvals', 'policies'], queryFn: () => api.get<Policy[]>('/approvals/policies') });
  const delegations = useQuery({ queryKey: ['approvals', 'delegations'], queryFn: () => api.get<Delegation[]>('/approvals/delegations') });
  const members = useQuery({ queryKey: ['/users'], enabled: can(user?.permissions,'settings:read'), queryFn: () => api.get<Member[]>('/users') });

  const refresh = () => { void tasks.refetch(); void flows.refetch(); void policies.refetch(); void delegations.refetch(); };
  const decide = useAction(async (a: { id: string; body: { approve: boolean; comment?: string } }) => api.post(`/approvals/tasks/${a.id}/decide`, a.body), { success: 'Decision recorded', invalidate: ['approvals', 'orders', 'change-requests', 'quotations'] });
  const policyAct = useAction(async (a: { id?: string; body: Policy }) => (a.id ? api.put(`/approvals/policies/${a.id}`, a.body) : api.post('/approvals/policies', a.body)), { success: 'Approval policy saved', invalidate: ['approvals'] });
  const deletePolicy = useAction(async (id: string) => api.del(`/approvals/policies/${id}`), { success: 'Policy deleted', invalidate: ['approvals'] });
  const delegationAct = useAction(async (body: { toUserId: string; startAt: string; endAt: string }) => api.post('/approvals/delegations', body), { success: 'Delegation created', invalidate: ['approvals'] });
  const removeDelegation = useAction(async (id: string) => api.del(`/approvals/delegations/${id}`), { success: 'Delegation removed', invalidate: ['approvals'] });
  const commentAct = useAction(async (a: { id: string; comment: string }) => api.post(`/approvals/flows/${a.id}/comments`, { comment: a.comment }), { success: 'Comment added', invalidate: ['approvals'] });
  const currency = user?.organization?.currency ?? 'INR';

  const openTasks = (tasks.data?.data ?? []).filter((t) => t.status === 'PENDING' || t.status === 'ESCALATED');
  const overdue = openTasks.filter((t) => t.dueAt && new Date(t.dueAt) < new Date()).length;

  const savePolicy = async () => {
    if (!policyOpen) return;
    const steps = policyOpen.steps && policyOpen.steps.length ? policyOpen.steps : [{ role: 'SALES_MANAGER', slaHours: 24 }];
    const body: Policy = { id: policyOpen.id ?? '', name: policyOpen.name ?? '', entityType: policyOpen.entityType ?? 'ORDER', conditionField: policyOpen.conditionField, conditionOp: policyOpen.conditionOp, conditionValue: policyOpen.conditionValue, conditionText: policyOpen.conditionText, steps, active: policyOpen.active ?? true };
    if (!body.name) return;
    const ok = await policyAct.run({ id: policyOpen.id, body });
    if (ok) setPolicyOpen(null);
  };

  return (
    <div>
      <PageHeader title="Approval Centre" subtitle={`${openTasks.length} task(s) waiting on you${overdue ? ` · ${overdue} overdue` : ''}. Decisions are recorded with the approver, timestamp and comment.`} actions={isAdmin ? <Button onClick={() => setPolicyOpen({ entityType: 'ORDER', steps: [{ role: 'SALES_MANAGER', slaHours: 24 }], active: true })}><Plus className="h-4 w-4" /> Approval policy</Button> : undefined} />
      <Tabs value={tab} onChange={setTab}><Tab id="tasks" label="My tasks" count={openTasks.length} /><Tab id="flows" label="All flows" count={flows.data?.data.length} /><Tab id="policies" label="Policies" count={policies.data?.data.length} /><Tab id="delegations" label="Delegations" count={delegations.data?.data.length} /></Tabs>

      {tab === 'tasks' && (
        <SectionCard className="mt-4" title="Tasks for you" subtitle="Sequential steps route to the next role after approval; parallel steps need every approver." flush>
          {tasks.isLoading ? <LoadingBlock /> : tasks.error ? <ErrorState message={tasks.error.message} /> : !openTasks.length ? <EmptyState title="Nothing waiting on you" description="New approval tasks routed to your role appear here." icon={<Clock className="h-5 w-5" />} /> : (
            <ul className="divide-y divide-white/[0.04]">
              {openTasks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 basis-full sm:flex-1 break-words">
                    <Link to={ENTITY_LINK[t.entityType]?.(t.entityId) ?? '/approvals'} className="block whitespace-normal break-words text-[13.5px] font-semibold text-slate-100 hover:text-white">{t.entityLabel}</Link>
                    <p className="text-[12px] text-slate-500">{humanize(t.entityType)} · step {t.stepIndex + 1} of {t.totalSteps} · {titleCaseRole(t.role)} · due {fmtDateTime(t.dueAt)}</p>
                  </div>
                  {t.amount != null && <span className="tabular text-[13px] font-semibold text-slate-200">{fmtMoney(t.amount, currency)}</span>}
                  <StatusBadge status={t.status} />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="success" size="sm" onClick={() => { setDecision({ task: t, approve: true }); setComment(''); }}><Check className="h-3.5 w-3.5" /> Approve</Button>
                    <Button variant="danger" size="sm" onClick={() => { setDecision({ task: t, approve: false }); setComment(''); }}><X className="h-3.5 w-3.5" /> Reject</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      {tab === 'flows' && (
        <SectionCard className="mt-4" title="Approval flows" subtitle="Every approval flow in your organization with its steps, decisions and comments" flush>
          {flows.isLoading ? <LoadingBlock /> : !flows.data?.data.length ? <EmptyState title="No approval flows" description="Flows are created when an order, quotation or change request matches an active policy." /> : (
            <div className="divide-y divide-white/[0.04]">
              {flows.data.data.map((f) => (
                <div key={f.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link to={ENTITY_LINK[f.entityType]?.(f.entityId) ?? '/approvals'} className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-slate-100 hover:text-white">{f.entityLabel}</Link>
                    {f.amount != null && <span className="tabular text-[13px] text-slate-300">{fmtMoney(f.amount, currency)}</span>}
                    <StatusBadge status={f.status} />
                    <span className="text-[11.5px] text-slate-500">{fmtDateTime(f.createdAt)}</span>
                  </div>
                  <ol className="mt-2 flex flex-wrap gap-2">
                    {f.tasks.map((t) => <li key={t.id} className="flex flex-wrap items-center gap-1.5 border border-white/[0.08] px-2 py-1 text-[11.5px]"><StatusBadge status={t.status} /><span className="text-slate-300">{titleCaseRole(t.role)}</span></li>)}
                  </ol>
                  {f.comments.length > 0 && <ul className="mt-2 space-y-1">{f.comments.map((c, i) => <li key={i} className="text-[12px] text-slate-400"><span className="font-medium text-slate-200">{c.authorName ?? 'Approver'}:</span> {c.comment}</li>)}</ul>}
                  <div className="mt-2 flex gap-2"><Input placeholder="Add a comment for approvers…" value={flowComment[f.id] ?? ''} onChange={(e) => setFlowComment({ ...flowComment, [f.id]: e.target.value })} /><Button variant="secondary" size="sm" loading={commentAct.loading} disabled={!(flowComment[f.id] ?? '').trim()} onClick={async () => { const ok = await commentAct.run({ id: f.id, comment: flowComment[f.id] }); if (ok) setFlowComment({ ...flowComment, [f.id]: '' }); }}>Comment</Button></div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {tab === 'policies' && (
        <SectionCard className="mt-4" title="Approval policies" subtitle="Policies are evaluated when an order, quotation or change request is submitted. Without a matching policy the item is auto-approved." actions={isAdmin ? <Button variant="secondary" size="sm" onClick={() => setPolicyOpen({ entityType: 'ORDER', steps: [{ role: 'SALES_MANAGER', slaHours: 24 }], active: true })}><Plus className="h-3.5 w-3.5" /> Add policy</Button> : undefined} flush>
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-white/[0.05] text-[12.5px]">
            <thead className="bg-white/[0.02]"><tr>{['Policy', 'Applies to', 'Condition', 'Steps', 'Status', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/[0.04]">
              {(policies.data?.data ?? []).map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.03]">
                  <td className="td text-left text-slate-100">{p.name}</td>
                  <td className="td text-left text-slate-300">{humanize(p.entityType)}</td>
                  <td className="td text-left text-slate-400">{p.conditionText ?? (p.conditionField ? `${p.conditionField} ${p.conditionOp ?? ''} ${p.conditionValue ?? ''}` : 'Always')}</td>
                  <td className="td text-left text-slate-300">{p.steps.map((s) => `${titleCaseRole(s.role)} (${s.slaHours}h${s.parallel ? ', parallel' : ''})`).join(' → ')}</td>
                  <td className="td"><ToggleState active={p.active} /></td>
                  <td className="td text-right">{isAdmin && <span className="flex justify-end gap-1"><Button variant="ghost" size="sm" onClick={() => setPolicyOpen(p)}>Edit</Button><Button variant="ghost" size="sm" onClick={() => void deletePolicy.run(p.id)}><Trash2 className="h-3.5 w-3.5" /></Button></span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </SectionCard>
      )}

      {tab === 'delegations' && (
        <SectionCard className="mt-4" title="Delegations" subtitle="Temporarily route your approval tasks to another member" actions={<Button variant="secondary" size="sm" onClick={() => setDelegationOpen(true)}><ArrowRightLeft className="h-3.5 w-3.5" /> New delegation</Button>} flush>
          {delegations.data?.data.length ? <ul className="divide-y divide-white/[0.04]">{delegations.data.data.map((d) => <li key={d.id} className="flex items-center gap-3 px-4 py-3 text-[12.5px]"><ArrowRightLeft className="h-4 w-4 text-slate-500" /><span className="flex-1 text-slate-200">{d.fromUserName ?? 'You'} → {d.toUserName ?? d.toUserId}</span><span className="text-slate-500">{fmtDateTime(d.startAt)} → {fmtDateTime(d.endAt)}</span><Button variant="ghost" size="sm" onClick={() => void removeDelegation.run(d.id)}>Remove</Button></li>)}</ul> : <p className="px-4 py-6 text-[12.5px] text-slate-500">No active delegations.</p>}
        </SectionCard>
      )}

      <Modal open={decision !== null} onClose={() => setDecision(null)} title={decision?.approve ? 'Approve this step?' : 'Reject this step?'} size="sm" footer={<><Button variant="secondary" onClick={() => setDecision(null)}>Cancel</Button><Button variant={decision?.approve ? 'success' : 'danger'} loading={decide.loading} onClick={async () => { if (decision) { const ok = await decide.run({ id: decision.task.id, body: { approve: decision.approve, comment } }); if (ok) { setDecision(null); refresh(); } } }}>{decision?.approve ? 'Approve' : 'Reject'}</Button></>}>
        {decision && <p className="mb-3 text-[13px] text-slate-300">{decision.task.entityLabel} · step {decision.task.stepIndex + 1} of {decision.task.totalSteps}</p>}
        <Field label={decision?.approve ? 'Comment (optional)' : 'Reason for rejection'} required={!decision?.approve}><Textarea value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
        {!decision?.approve && <p className="mt-2 text-[11.5px] text-slate-500">A rejection ends the flow and notifies the requester.</p>}
      </Modal>

      <Modal open={policyOpen !== null} onClose={() => setPolicyOpen(null)} title={policyOpen?.id ? 'Edit approval policy' : 'New approval policy'} size="lg" footer={<><Button variant="secondary" onClick={() => setPolicyOpen(null)}>Cancel</Button><Button loading={policyAct.loading} disabled={!policyOpen?.name} onClick={() => void savePolicy()}>{policyOpen?.id ? 'Save' : 'Create policy'}</Button></>}>
        {policyOpen && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Policy name" required><Input value={policyOpen.name ?? ''} onChange={(e) => setPolicyOpen({ ...policyOpen, name: e.target.value })} placeholder="Orders with reduced delivery" /></Field>
              <Field label="Applies to"><Select value={policyOpen.entityType ?? 'ORDER'} onChange={(e) => setPolicyOpen({ ...policyOpen, entityType: e.target.value })}>{['ORDER', 'QUOTATION', 'CHANGE_REQUEST'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
              <Field label="Condition field" hint="Examples: total, riskLevel, additionalCost, marginPct, deliveryReductionDays, materialChanged"><Input value={policyOpen.conditionField ?? ''} onChange={(e) => setPolicyOpen({ ...policyOpen, conditionField: e.target.value })} /></Field>
              <Field label="Operator"><Select value={policyOpen.conditionOp ?? ''} onChange={(e) => setPolicyOpen({ ...policyOpen, conditionOp: e.target.value })}><option value="">Always applies</option>{['GT', 'GTE', 'LT', 'LTE', 'EQ', 'NEQ', 'IN'].map((o) => <option key={o} value={o}>{o}</option>)}</Select></Field>
              <Field label="Value"><Input value={policyOpen.conditionValue ?? ''} onChange={(e) => setPolicyOpen({ ...policyOpen, conditionValue: e.target.value })} /></Field>
              <Field label="Description"><Input value={policyOpen.conditionText ?? ''} onChange={(e) => setPolicyOpen({ ...policyOpen, conditionText: e.target.value })} placeholder="Delivery reduced by more than 10 days" /></Field>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between"><p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">Steps (sequential)</p><Button variant="secondary" size="sm" onClick={() => setPolicyOpen({ ...policyOpen, steps: [...(policyOpen.steps ?? []), { role: 'FINANCE_MANAGER', slaHours: 24 }] })}><Plus className="h-3.5 w-3.5" /> Add step</Button></div>
              <div className="space-y-2">
                {(policyOpen.steps ?? []).map((s, i) => (
                  <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_120px_110px_36px] gap-2">
                    <Select aria-label="Role" value={s.role} onChange={(e) => setPolicyOpen({ ...policyOpen, steps: (policyOpen.steps ?? []).map((x, j) => (j === i ? { ...x, role: e.target.value } : x)) })}>{ROLES.map((r) => <option key={r} value={r}>{titleCaseRole(r)}</option>)}</Select>
                    <Input aria-label="SLA hours" type="number" min={1} value={s.slaHours} onChange={(e) => setPolicyOpen({ ...policyOpen, steps: (policyOpen.steps ?? []).map((x, j) => (j === i ? { ...x, slaHours: Number(e.target.value) } : x)) })} />
                    <Select aria-label="Mode" value={s.parallel ? 'parallel' : 'sequential'} onChange={(e) => setPolicyOpen({ ...policyOpen, steps: (policyOpen.steps ?? []).map((x, j) => (j === i ? { ...x, parallel: e.target.value === 'parallel' } : x)) })}><option value="sequential">Sequential</option><option value="parallel">Parallel</option></Select>
                    <Button variant="ghost" size="sm" aria-label="Remove step" onClick={() => setPolicyOpen({ ...policyOpen, steps: (policyOpen.steps ?? []).filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-[12.5px] text-slate-300"><input type="checkbox" checked={policyOpen.active ?? true} onChange={(e) => setPolicyOpen({ ...policyOpen, active: e.target.checked })} /> Active</label>
          </div>
        )}
      </Modal>

      <Modal open={delegationOpen} onClose={() => setDelegationOpen(false)} title="Delegate your approvals" size="sm" footer={<><Button variant="secondary" onClick={() => setDelegationOpen(false)}>Cancel</Button><Button loading={delegationAct.loading} disabled={!delegation.toUserId || !delegation.startAt || !delegation.endAt} onClick={async () => { const ok = await delegationAct.run({ toUserId: delegation.toUserId, startAt: new Date(delegation.startAt).toISOString(), endAt: new Date(delegation.endAt).toISOString() }); if (ok) setDelegationOpen(false); }}>Create delegation</Button></>}>
        <div className="space-y-3">
          {!can(user?.permissions,'settings:read') && <p role="status">Ask an administrator with team access to arrange delegation.</p>}
          {members.isError && <ErrorState message={members.error.message} onRetry={()=>void members.refetch()} />}
          <Field label="Delegate to" required><Select value={delegation.toUserId} onChange={(e) => setDelegation({ ...delegation, toUserId: e.target.value })}><option value="">Select member…</option>{(members.data?.data ?? []).filter((m) => m.id !== user?.id && m.status === 'ACTIVE').map((m) => <option key={m.id} value={m.id}>{m.name} · {titleCaseRole(m.role)}</option>)}</Select></Field>
          <Field label="From" required><Input type="datetime-local" value={delegation.startAt} onChange={(e) => setDelegation({ ...delegation, startAt: e.target.value })} /></Field>
          <Field label="Until" required><Input type="datetime-local" value={delegation.endAt} onChange={(e) => setDelegation({ ...delegation, endAt: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

function ToggleState({ active }: { active: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold ring-1 ${active ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25' : 'bg-slate-400/10 text-slate-400 ring-slate-400/20'}`}><span className={`h-1.5 w-1.5 ${active ? 'bg-emerald-400' : 'bg-slate-500'}`} />{active ? 'Active' : 'Inactive'}</span>;
}
