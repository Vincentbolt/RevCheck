import { useMemo, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Crown, KeyRound, Mail, Pencil, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth, can } from '../../stores/auth';
import { useAction } from '../../hooks/useAction';
import {
  Badge, Button, ConfirmDialog, Crumb, ErrorState, Field, HelpTip, Input, LoadingBlock, Modal, PageHeader, Select, Tab, Tabs,
} from '../../components/ui';
import { DataTable, SearchInput, type Column } from '../../components/DataTable';
import { fmtAgo, titleCaseRole } from '../../lib/format';

// ─── Types (verified against OrganizationController + live responses) ─────────

interface Member {
  id: string; membershipId: string; name: string; email: string; jobTitle?: string; phone?: string;
  role: string; status: string; isOwner: boolean; departmentId?: string | null; department?: string | null;
  lastLoginAt?: string; mfaEnabled: boolean; emailVerified: boolean;
}
interface Invitation { id: string; email: string; role: string; departmentId?: string | null; expiresAt: string; acceptedAt?: string; createdAt: string; invitedBy?: string }
interface Department { id: string; code: string; name: string }

/** Selectable organisation roles (Role.java). OWNER is excluded: ownership transfer is not exposed by the API. */
const ROLES = ['ADMIN', 'SALES_MANAGER', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'QUALITY_ENGINEER', 'FINANCE_MANAGER', 'PROCUREMENT_MANAGER', 'REVIEWER', 'AUDITOR'];

function inviteStatus(i: Invitation): string {
  if (i.acceptedAt) return 'ACCEPTED';
  return new Date(i.expiresAt).getTime() < Date.now() ? 'EXPIRED' : 'PENDING';
}

/** Settings sub-navigation shared by every page under /settings. */
function SettingsNav({ active }: { active: string }) {
  const items: Array<[string, string]> = [['/settings', 'Organisation'], ['/settings/team', 'Team'], ['/settings/rules', 'Rules'], ['/settings/profile', 'Profile'], ['/settings/subscription', 'Subscription']];
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-white/[0.09]">
      {items.map(([to, label]) => (
        <NavLink key={to} to={to} end={to === '/settings'}
          className={({ isActive }) => `-mb-px border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition ${isActive ? 'border-brand-500 text-slate-50' : 'border-transparent text-slate-500 hover:border-white/25 hover:text-slate-200'}`}>
          {label}
        </NavLink>
      ))}
    </div>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function TeamSettings() {
  const { user } = useAuth();
  const writable = can(user?.permissions, 'settings:write');
  const [tab, setTab] = useState('members');

  const members = useQuery({ queryKey: ['users'], queryFn: () => api.get<Member[]>('/users') });
  const invites = useQuery({ queryKey: ['invitations'], queryFn: () => api.get<Invitation[]>('/invitations') });
  const deps = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Department[]>('/organization/departments') });
  const rows = members.data?.data;
  const departments = deps.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Team & Roles"
        subtitle={user?.organization ? `Each active member of ${user.organization.name} uses one seat, including the owner. Invite new colleagues under Invitations. Use Add member for existing accounts.` : 'People with access to this organisation.'}
        breadcrumb={<Crumb><Link to="/settings" className="hover:text-slate-200">Settings</Link></Crumb>}
      />
      <SettingsNav active="/settings/team" />

      {!writable && (
        <div className="mb-4 flex items-center gap-2.5 border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-[12.5px] text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500" />
          You have read-only access. Only owners and admins can manage members, invitations and departments.
        </div>
      )}

      <Tabs value={tab} onChange={setTab}>
        <Tab id="members" label="Members" count={rows?.length} />
        <Tab id="invitations" label="Invitations" count={invites.data?.data?.length} />
        <Tab id="departments" label="Departments" count={departments.length} />
      </Tabs>

      <div className="mt-4">
        {tab === 'members' && <MembersTab rows={rows} loading={members.isFetching} error={members.error?.message ?? null} refetch={() => void members.refetch()} departments={departments} writable={writable} currentUserId={user?.id} />}
        {tab === 'invitations' && <InvitationsTab rows={invites.data?.data} loading={invites.isFetching} error={invites.error?.message ?? null} refetch={() => void invites.refetch()} departments={departments} members={rows} writable={writable} />}
        {tab === 'departments' && <DepartmentsTab rows={departments} loading={deps.isFetching} error={deps.error?.message ?? null} refetch={() => void deps.refetch()} members={rows} writable={writable} />}
      </div>
    </div>
  );
}

// ─── Members ────────────────────────────────────────────────────────────────

function MembersTab({ rows, loading, error, refetch, departments, writable, currentUserId }: {
  rows: Member[] | undefined; loading: boolean; error: string | null; refetch: () => void; departments: Department[]; writable: boolean; currentUserId?: string;
}) {
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [deactivating, setDeactivating] = useState<Member | null>(null);

  const deactivate = useAction((m: Member) => api.del<null>(`/users/${m.membershipId}`), {
    success: (m) => `${(m as { name?: string } | null)?.name} deactivated. They can no longer sign in to this organisation.`, invalidate: ['users'],
  });
  const reactivate = useAction((m: Member) => api.post<null>(`/users/${m.membershipId}/reactivate`), {
    success: (m) => `${(m as { name?: string } | null)?.name} reactivated.`, invalidate: ['users'],
  });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s || !rows) return rows;
    return rows.filter((m) => `${m.name} ${m.email} ${m.role} ${m.department ?? ''}`.toLowerCase().includes(s));
  }, [q, rows]);

  const columns: Array<Column<Member>> = [
    {
      key: 'name', header: 'Member', render: (m) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-100">{m.name}</span>
            {m.isOwner && <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25"><Crown className="h-3 w-3" />Owner</Badge>}
            {m.id === currentUserId && <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">You</Badge>}
          </div>
          <p className="text-[12px] text-slate-500">{m.email}{m.jobTitle ? ` · ${m.jobTitle}` : ''}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (m) => <span className="text-slate-200">{titleCaseRole(m.role)}</span> },
    { key: 'department', header: 'Department', render: (m) => m.department ?? <span className="text-slate-600">—</span> },
    { key: 'status', header: 'Status', render: (m) => (m.status ? <Badge className={m.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25' : 'bg-slate-400/10 text-slate-400 ring-slate-400/20'}>{m.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge> : '—') },
    {
      key: 'security', header: 'Security', render: (m) => (
        <div className="flex items-center gap-3 text-[12px] text-slate-500">
          <span className="inline-flex items-center gap-1" title={m.mfaEnabled ? 'Multi-factor authentication enabled' : 'Multi-factor authentication not enabled'}><KeyRound className={`h-3.5 w-3.5 ${m.mfaEnabled ? 'text-emerald-400' : 'text-slate-600'}`} />{m.mfaEnabled ? 'MFA' : 'No MFA'}</span>
          <span className="inline-flex items-center gap-1" title={m.emailVerified ? 'Email address verified' : 'Email address not verified yet'}><Mail className={`h-3.5 w-3.5 ${m.emailVerified ? 'text-emerald-400' : 'text-amber-400'}`} />{m.emailVerified ? 'Verified' : 'Unverified'}</span>
        </div>
      ),
    },
    { key: 'lastLoginAt', header: 'Last sign-in', render: (m) => <span title={m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleString() : undefined}>{m.lastLoginAt ? fmtAgo(m.lastLoginAt) : <span className="text-slate-600">Never</span>}</span> },
    ...(writable ? [{
      key: 'actions', header: '', align: 'right' as const, render: (m: Member) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {m.status === 'ACTIVE' ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => setEditing(m)} aria-label={`Change role for ${m.name}`}><Pencil className="h-3.5 w-3.5" />Role</Button>
              {!m.isOwner && <Button size="sm" variant="ghost" onClick={() => setDeactivating(m)} aria-label={`Deactivate ${m.name}`}><Trash2 className="h-3.5 w-3.5" />Deactivate</Button>}
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => void reactivate.run(m)} loading={reactivate.loading} aria-label={`Reactivate ${m.name}`}><RotateCcw className="h-3.5 w-3.5" />Reactivate</Button>
          )}
        </div>
      ),
    }] : []),
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search members…" className="w-full sm:w-72" />
        {writable && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add member</Button>}
      </div>

      {error ? <ErrorState message={error} onRetry={refetch} /> : !rows ? <LoadingBlock label="Loading members…" /> : (
        <DataTable
          columns={columns} rows={filtered} loading={loading && !rows} dense
          emptyTitle={q ? 'No members match your search.' : 'No members yet.'}
          emptyDescription={q ? 'Try a different name, email or role.' : 'Add a member or send an invitation to get your team started.'}
          emptyAction={!q && writable ? <Button size="sm" onClick={() => setAdding(true)}><Plus className="h-3.5 w-3.5" />Add member</Button> : undefined}
        />
      )}

      {adding && <AddMemberModal departments={departments} onClose={() => setAdding(false)} />}
      {editing && <EditRoleModal member={editing} departments={departments} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={Boolean(deactivating)} title="Deactivate member" confirmLabel="Deactivate" loading={deactivate.loading}
        message={deactivating ? `${deactivating.name} (${deactivating.email}) will immediately lose access to this organisation. Their history is kept and you can reactivate them later.` : ''}
        onConfirm={async () => { if (await deactivate.run(deactivating!) !== undefined) setDeactivating(null); }}
        onCancel={() => setDeactivating(null)}
      />
    </>
  );
}

function AddMemberModal({ departments, onClose }: { departments: Department[]; onClose: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'REVIEWER', departmentId: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const add = useAction((b: { email: string; name: string; role: string; departmentId?: string; password?: string }) => api.post<{ userId: string; membershipId: string; temporaryPasswordIssued: boolean }>('/users', b), {
    success: (r) => (r.temporaryPasswordIssued ? 'Member added. A temporary password has been emailed to them.' : 'Member added.'),
    invalidate: ['users'],
    onError: () => setErrors({}),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter a valid email address.';
    if (form.password && form.password.length < 10) errs.password = 'Use at least 10 characters, or leave blank to email a temporary password.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const ok = await add.run({ email: form.email.trim(), name: form.name.trim(), role: form.role, departmentId: form.departmentId || undefined, password: form.password || undefined });
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Add member" description="Existing users keep their login. For a new colleague, prefer Invite member so they can choose a password. If you set an initial password here, share it privately."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={add.loading} onClick={() => void (document.getElementById('add-member-form') as HTMLFormElement | null)?.requestSubmit()}>Add member</Button></>}>
      <form id="add-member-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={errors.name}><Input value={form.name} onChange={set('name')} autoComplete="off" autoFocus /></Field>
          <Field label="Work email" required error={errors.email}><Input type="email" value={form.email} onChange={set('email')} autoComplete="off" /></Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Role" required hint="Owners and admins can change this later."><Select value={form.role} onChange={set('role')}>{ROLES.map((r) => <option key={r} value={r}>{titleCaseRole(r)}</option>)}</Select></Field>
          <Field label="Department"><Select value={form.departmentId} onChange={set('departmentId')}><option value="">No department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}</Select></Field>
        </div>
        <Field label="Initial password" error={errors.password} hint="Optional. Leave blank to generate a temporary password and email it — the member must change it after signing in.">
          <Input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" minLength={10} />
        </Field>
      </form>
    </Modal>
  );
}

function EditRoleModal({ member, departments, onClose }: { member: Member; departments: Department[]; onClose: () => void }) {
  const self = member.id === useAuth().user?.id;
  const [form, setForm] = useState({ role: member.role, departmentId: member.departmentId ?? '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const save = useAction((b: { role: string; departmentId?: string }) => api.put<null>(`/users/${member.membershipId}`, b), {
    success: `Role updated for ${member.name}.`, invalidate: ['users'],
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await save.run({ role: form.role, departmentId: form.departmentId || undefined });
    if (ok !== undefined) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Change role" description={`${member.name} · ${member.email}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.loading} onClick={() => void (document.getElementById('edit-role-form') as HTMLFormElement | null)?.requestSubmit()}>Save changes</Button></>}>
      <form id="edit-role-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Role" hint={member.isOwner ? "The organisation owner's role cannot be changed." : self ? 'You cannot change your own role here, to avoid locking yourself out.' : undefined}>
          <Select value={form.role} onChange={set('role')} disabled={member.isOwner || self}>
            {(member.role === 'OWNER' ? ['OWNER', ...ROLES] : ROLES).map((r) => <option key={r} value={r}>{r === 'OWNER' ? 'Owner' : titleCaseRole(r)}</option>)}
          </Select>
        </Field>
        <Field label="Department"><Select value={form.departmentId} onChange={set('departmentId')}><option value="">No department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}</Select></Field>
      </form>
    </Modal>
  );
}

// ─── Invitations ────────────────────────────────────────────────────────────

function InvitationsTab({ rows, loading, error, refetch, departments, members, writable }: {
  rows: Invitation[] | undefined; loading: boolean; error: string | null; refetch: () => void; departments: Department[]; members?: Member[]; writable: boolean;
}) {
  const [inviting, setInviting] = useState(false);
  const nameById = useMemo(() => new Map((members ?? []).map((m) => [m.id, m.name])), [members]);
  const depById = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);

  const columns: Array<Column<Invitation>> = [
    {
      key: 'email', header: 'Invited', render: (i) => (
        <div className="min-w-0">
          <p className="font-medium text-slate-100">{i.email}</p>
          <p className="text-[12px] text-slate-500">Invited {fmtAgo(i.createdAt)}{i.invitedBy ? ` by ${nameById.get(i.invitedBy) ?? 'a member'}` : ''}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (i) => <span className="text-slate-200">{titleCaseRole(i.role)}</span> },
    { key: 'departmentId', header: 'Department', render: (i) => (i.departmentId ? depById.get(i.departmentId) ?? '—' : <span className="text-slate-600">—</span>) },
    { key: 'status', header: 'Status', render: (i) => {
      const s = inviteStatus(i);
      return <Badge className={s === 'PENDING' ? 'bg-amber-500/10 text-amber-300 ring-amber-400/25' : s === 'ACCEPTED' ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25' : 'bg-slate-400/10 text-slate-400 ring-slate-400/20'}>{s === 'PENDING' ? 'Pending' : s === 'ACCEPTED' ? 'Accepted' : 'Expired'}</Badge>;
    } },
    { key: 'expiresAt', header: 'Expires', render: (i) => (i.acceptedAt ? <span className="text-slate-600">Used {fmtAgo(i.acceptedAt)}</span> : `on ${new Date(i.expiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`) },
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-slate-500">Invitations email a secure sign-up link that is valid for 7 days. Pending invitations for the same address are replaced when a new one is sent.</p>
        {writable && <Button onClick={() => setInviting(true)}><Plus className="h-4 w-4" />Invite member</Button>}
      </div>
      {error ? <ErrorState message={error} onRetry={refetch} /> : !rows ? <LoadingBlock label="Loading invitations…" /> : (
        <DataTable columns={columns} rows={rows} loading={loading && !rows} dense emptyTitle="No invitations sent yet." emptyDescription="Invite a colleague by email — they choose their own password when they accept." />
      )}
      {inviting && <InviteModal departments={departments} onClose={() => setInviting(false)} />}
    </>
  );
}

function InviteModal({ departments, onClose }: { departments: Department[]; onClose: () => void }) {
  const [form, setForm] = useState({ email: '', role: 'REVIEWER', departmentId: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const invite = useAction((b: { email: string; role: string; departmentId?: string }) => api.post<Invitation>('/invitations', b), {
    success: `Invitation sent to ${form.email.trim() || 'the member'}.`, invalidate: ['invitations'],
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter a valid email address.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const ok = await invite.run({ email: form.email.trim(), role: form.role, departmentId: form.departmentId || undefined });
    if (ok !== undefined) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Invite member" description="They receive an email with a link to set a password and join this organisation."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={invite.loading} onClick={() => void (document.getElementById('invite-form') as HTMLFormElement | null)?.requestSubmit()}>Send invitation</Button></>}>
      <form id="invite-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Work email" required error={errors.email}><Input type="email" value={form.email} onChange={set('email')} autoComplete="off" autoFocus /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Role" required><Select value={form.role} onChange={set('role')}>{ROLES.map((r) => <option key={r} value={r}>{titleCaseRole(r)}</option>)}</Select></Field>
          <Field label="Department"><Select value={form.departmentId} onChange={set('departmentId')}><option value="">No department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}</Select></Field>
        </div>
        <HelpTip summary="What happens next?">The invitation expires after 7 days. Sending another invitation to the same address invalidates the previous link. If the person is already a member, add them from the Members tab instead.</HelpTip>
      </form>
    </Modal>
  );
}

// ─── Departments ────────────────────────────────────────────────────────────

function DepartmentsTab({ rows, loading, error, refetch, members, writable }: {
  rows: Department[]; loading: boolean; error: string | null; refetch: () => void; members?: Member[]; writable: boolean;
}) {
  const [editing, setEditing] = useState<Department | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Department | null>(null);
  const countByDept = useMemo(() => {
    const m = new Map<string, number>();
    (members ?? []).forEach((x) => { if (x.departmentId) m.set(x.departmentId, (m.get(x.departmentId) ?? 0) + 1); });
    return m;
  }, [members]);

  const remove = useAction((d: Department) => api.del<null>(`/organization/departments/${d.id}`), {
    success: (d) => `Department ${(d as { name?: string } | null)?.name} deleted.`, invalidate: ['departments', 'users'],
  });

  const columns: Array<Column<Department>> = [
    { key: 'code', header: 'Code', render: (d) => <span className="font-mono text-[12.5px] text-slate-200">{d.code}</span> },
    { key: 'name', header: 'Name', render: (d) => <span className="font-medium text-slate-100">{d.name}</span> },
    { key: 'members', header: 'Members', align: 'right', render: (d) => <span className="tabular">{countByDept.get(d.id) ?? 0}</span> },
    ...(writable ? [{
      key: 'actions', header: '', align: 'right' as const, render: (d: Department) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => setEditing(d)} aria-label={`Edit ${d.name}`}><Pencil className="h-3.5 w-3.5" />Edit</Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(d)} aria-label={`Delete ${d.name}`}><Trash2 className="h-3.5 w-3.5" />Delete</Button>
        </div>
      ),
    }] : []),
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-slate-500">Departments group members for routing. Business rules reference department codes when a finding needs a decision.</p>
        {writable && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Add department</Button>}
      </div>
      {error ? <ErrorState message={error} onRetry={refetch} /> : loading && !rows.length ? <LoadingBlock label="Loading departments…" /> : (
        <DataTable columns={columns} rows={rows} dense emptyTitle="No departments yet." emptyDescription="Departments help route findings and approvals to the right team."
          emptyAction={writable ? <Button size="sm" onClick={() => setCreating(true)}><Plus className="h-3.5 w-3.5" />Add department</Button> : undefined} />
      )}
      {(creating || editing) && (
        <DepartmentModal department={editing} onClose={() => { setCreating(false); setEditing(null); }} />
      )}
      <ConfirmDialog
        open={Boolean(deleting)} title="Delete department" confirmLabel="Delete" loading={remove.loading}
        message={deleting ? `Delete ${deleting.name} (${deleting.code})? ${countByDept.get(deleting.id) ?? 0} member(s) will be moved to “No department”. Rules that reference this department code keep their text but no longer resolve to a team.` : ''}
        onConfirm={async () => { if (await remove.run(deleting!) !== undefined) setDeleting(null); }}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

function DepartmentModal({ department, onClose }: { department: Department | null; onClose: () => void }) {
  const [form, setForm] = useState({ code: department?.code ?? '', name: department?.name ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const save = useAction((b: { code: string; name: string }) => (department ? api.put<Department>(`/organization/departments/${department.id}`, b) : api.post<Department>('/organization/departments', b)), {
    success: department ? 'Department updated.' : 'Department created.', invalidate: ['departments', 'users'],
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.code.trim()) errs.code = 'Code is required.';
    else if (!/^[A-Za-z0-9_-]+$/.test(form.code.trim())) errs.code = 'Use letters, numbers, hyphens or underscores only.';
    if (!form.name.trim()) errs.name = 'Name is required.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const ok = await save.run({ code: form.code.trim(), name: form.name.trim() });
    if (ok !== undefined) onClose();
  };

  return (
    <Modal open onClose={onClose} title={department ? 'Edit department' : 'Add department'} description="Codes are stored in upper case and used by business rules (e.g. SALES, FINANCE)."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.loading} onClick={() => void (document.getElementById('department-form') as HTMLFormElement | null)?.requestSubmit()}>{department ? 'Save changes' : 'Create department'}</Button></>}>
      <form id="department-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Code" required error={errors.code}><Input value={form.code} onChange={set('code')} autoComplete="off" autoFocus placeholder="SALES" /></Field>
          <Field label="Name" required error={errors.name}><Input value={form.name} onChange={set('name')} autoComplete="off" placeholder="Sales" /></Field>
        </div>
      </form>
    </Modal>
  );
}
