import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, KeyRound, Laptop, LogOut, MonitorSmartphone, ShieldCheck, X } from 'lucide-react';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../stores/auth';
import { useAction } from '../../hooks/useAction';
import { Badge, Button, ConfirmDialog, CopyButton, Crumb, ErrorState, Field, Input, LoadingBlock, Modal, PageHeader, SectionCard } from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtAgo, fmtDate, fmtDateTime } from '../../lib/format';

// ─── Types (verified against AuthController / OrganizationController + live responses) ───

interface Profile { id: string; name: string; email: string; jobTitle?: string; phone?: string; mfaEnabled: boolean; emailVerified: boolean; lastLoginAt?: string; createdAt: string }
interface Session { id: string; deviceInfo: string; ipAddress: string; createdAt: string; lastUsedAt: string; expiresAt: string; current: boolean }

/** Mirrors backend PasswordPolicy.java so the form can explain a rejection before it happens. */
const MIN_LENGTH = 10;
const COMMON_PHRASES = ['password', 'qwerty', '12345678', 'revcheck', 'letmein', 'iloveyou'];

function SettingsNav() {
  const items: Array<[string, string]> = [['/settings', 'Organisation'], ['/settings/team', 'Team'], ['/settings/rules', 'Rules'], ['/settings/profile', 'Profile'], ['/settings/subscription', 'Subscription']];
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-white/[0.09]">
      {items.map(([to, label]) => (
        <Link key={to} to={to} className={`-mb-px border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition ${to === '/settings/profile' ? 'border-brand-500 text-slate-50' : 'border-transparent text-slate-500 hover:border-white/25 hover:text-slate-200'}`}>{label}</Link>
      ))}
    </div>
  );
}

function describeDevice(ua: string): string {
  if (!ua) return 'Unknown device';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl\//i.test(ua) ? 'curl' : '';
  return [browser, os].filter(Boolean).join(' · ') || ua.slice(0, 48);
}

export default function ProfileSettings() {
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api.get<Profile>('/profile') });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => api.get<Session[]>('/auth/sessions') });
  const p = profile.data?.data;

  return (
    <div>
      <PageHeader title="Profile & Security" subtitle="Your personal details, password, multi-factor authentication and active sign-in sessions."
        breadcrumb={<Crumb><Link to="/settings" className="hover:text-slate-200">Settings</Link></Crumb>} />
      <SettingsNav />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          {profile.error ? <ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} /> : !p ? <LoadingBlock label="Loading profile…" /> : (
            <>
              <ProfileForm key={p.id} profile={p} />
              <PasswordCard />
            </>
          )}
        </div>
        <div className="space-y-4">
          {profile.error ? <ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} /> : !p ? <LoadingBlock label="Loading security settings…" /> : (
            <MfaCard mfaEnabled={p.mfaEnabled} emailVerified={p.emailVerified} />
          )}
          <SessionsCard rows={sessions.data?.data} loading={sessions.isFetching} error={sessions.error?.message ?? null} refetch={() => void sessions.refetch()} />
        </div>
      </div>
    </div>
  );
}

// ─── Profile ────────────────────────────────────────────────────────────────

function ProfileForm({ profile }: { profile: Profile }) {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({ name: profile.name, jobTitle: profile.jobTitle ?? '', phone: profile.phone ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = form.name !== profile.name || form.jobTitle !== (profile.jobTitle ?? '') || form.phone !== (profile.phone ?? '');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const save = useAction((b: { name: string; jobTitle: string; phone: string }) => api.put<null>('/profile', b), {
    success: 'Profile updated.', invalidate: ['profile'],
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Name is required.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    // The API replaces job title and phone on every save, so both are always sent.
    if (await save.run({ name: form.name.trim(), jobTitle: form.jobTitle.trim(), phone: form.phone.trim() }) !== undefined) await refreshUser();
  };

  const initials = profile.name.split(' ').map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'U';

  return (
    <SectionCard title="Profile" subtitle="How you appear to colleagues on approvals and activity.">
      <div className="mb-5 flex items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center bg-brand-700 text-[15px] font-bold text-white">{initials}</div>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-slate-100">{profile.name}</p>
          <p className="truncate text-[12.5px] text-slate-500">{profile.email}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Badge className={profile.emailVerified ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25' : 'bg-amber-500/10 text-amber-300 ring-amber-400/25'}>{profile.emailVerified ? 'Email verified' : 'Email not verified'}</Badge>
            <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">Member since {fmtDate(profile.createdAt)}</Badge>
            {profile.lastLoginAt && <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">Last sign-in {fmtAgo(profile.lastLoginAt)}</Badge>}
          </div>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Full name" required error={errors.name}><Input value={form.name} onChange={set('name')} autoComplete="name" /></Field>
        <Field label="Job title" hint="Shown next to your name on approvals."><Input value={form.jobTitle} onChange={set('jobTitle')} autoComplete="organization-title" /></Field>
        <Field label="Phone"><Input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></Field>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
          <p className="text-[12px] text-slate-500">Email address and role are managed by your organisation in <strong className="font-medium text-slate-400">Team & Roles</strong>.</p>
          <Button type="submit" loading={save.loading} disabled={!dirty}>Save profile</Button>
        </div>
      </form>
    </SectionCard>
  );
}

// ─── Password ───────────────────────────────────────────────────────────────

function PasswordCard() {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const lower = form.next.toLowerCase();
  const checks = [
    { label: `At least ${MIN_LENGTH} characters`, ok: form.next.length >= MIN_LENGTH },
    { label: 'Contains a letter and a number', ok: /[A-Za-z]/.test(form.next) && /\d/.test(form.next) },
    { label: 'Avoids common phrases (password, qwerty, revcheck…)', ok: form.next.length > 0 && !COMMON_PHRASES.some((c) => lower.includes(c)) },
    { label: 'Matches the confirmation', ok: form.next.length > 0 && form.next === form.confirm },
  ];

  const change = useAction((b: { currentPassword: string; newPassword: string }) => api.post<null>('/auth/change-password', b), {
    success: 'Password changed. Use it the next time you sign in.',
    onError: (e) => { const m = errorMessage(e); setErrors(/current password/i.test(m) ? { current: m } : { next: m }); },
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.current) errs.current = 'Enter your current password.';
    if (!checks.every((c) => c.ok)) errs.next = 'New password does not meet the policy below.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (await change.run({ currentPassword: form.current, newPassword: form.next }) !== undefined) setForm({ current: '', next: '', confirm: '' });
  };

  return (
    <SectionCard title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-slate-500" />Password</span>} subtitle="Choose a phrase that is long rather than complex.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Current password" required error={errors.current}><Input type="password" value={form.current} onChange={set('current')} autoComplete="current-password" /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="New password" required error={errors.next}><Input type="password" value={form.next} onChange={set('next')} autoComplete="new-password" /></Field>
          <Field label="Confirm new password"><Input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" /></Field>
        </div>
        <ul className="grid grid-cols-1 gap-1.5 border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label} className={`flex items-center gap-2 text-[12px] ${c.ok ? 'text-emerald-300' : 'text-slate-500'}`}>
              {c.ok ? <Check className="h-3.5 w-3.5 shrink-0" /> : <X className="h-3.5 w-3.5 shrink-0 opacity-60" />}
              {c.label}
            </li>
          ))}
        </ul>
        <div className="flex justify-end border-t border-white/[0.08] pt-4">
          <Button type="submit" loading={change.loading} disabled={!form.current || !form.next}>Change password</Button>
        </div>
      </form>
    </SectionCard>
  );
}

// ─── Multi-factor authentication ────────────────────────────────────────────

function MfaCard({ mfaEnabled, emailVerified }: { mfaEnabled: boolean; emailVerified: boolean }) {
  const { refreshUser } = useAuth();
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [disabling, setDisabling] = useState(false);
  const [code, setCode] = useState('');

  const begin = useAction(() => api.post<{ secret: string; otpauthUrl: string }>('/auth/mfa/setup', {}), { success: undefined });
  const confirm = useAction((c: string) => api.post<null>('/auth/mfa/confirm', { code: c }), {
    success: 'Multi-factor authentication is now enabled.', invalidate: ['profile'],
  });
  const disable = useAction((c: string) => api.post<null>('/auth/mfa/disable', { code: c }), {
    success: 'Multi-factor authentication disabled.', invalidate: ['profile'],
  });

  const startSetup = async () => {
    const r = await begin.run(undefined);
    if (r) { setCode(''); setSetup(r); }
  };
  const finishSetup = async () => {
    if (await confirm.run(code.trim()) !== undefined) { setSetup(null); await refreshUser(); }
  };
  const finishDisable = async () => {
    if (await disable.run(code.trim()) !== undefined) { setDisabling(false); await refreshUser(); }
  };

  return (
    <SectionCard title={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-slate-500" />Multi-factor authentication</span>} subtitle="Require a code from your authenticator app at every sign-in.">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={`flex h-9 w-9 items-center justify-center ${mfaEnabled ? 'bg-emerald-700/[0.25]' : 'bg-white/[0.04]'}`}><ShieldCheck className={`h-4 w-4 ${mfaEnabled ? 'text-emerald-300' : 'text-slate-500'}`} /></span>
          <div>
            <p className="text-[13.5px] font-semibold text-slate-100">{mfaEnabled ? 'Authenticator app connected' : 'Not set up'}</p>
            <p className="text-[12px] text-slate-500">{mfaEnabled ? 'A six-digit code is required when you sign in.' : 'Your password alone protects this account.'}</p>
          </div>
        </div>
        {mfaEnabled
          ? <Button variant="secondary" onClick={() => { setCode(''); setDisabling(true); }}>Disable two-factor</Button>
          : <Button onClick={() => void startSetup()} loading={begin.loading}>Set up authenticator</Button>}
      </div>

      <div className="mt-4 space-y-1.5 border-t border-white/[0.08] pt-4 text-[12.5px] text-slate-500">
        <p className="flex items-center gap-2"><Check className={`h-3.5 w-3.5 ${emailVerified ? 'text-emerald-400' : 'text-amber-400'}`} />Email address {emailVerified ? 'verified' : 'not verified — verification is required for account recovery'}</p>
        <p className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-400" />Sessions expire after 30 days; you can revoke them below</p>
      </div>

      <Modal open={Boolean(setup)} onClose={() => setSetup(null)} title="Set up authenticator" description="Works with any TOTP app such as Google Authenticator, Authy or 1Password."
        footer={<><Button variant="secondary" onClick={() => setSetup(null)}>Cancel</Button><Button onClick={() => void finishSetup()} loading={confirm.loading} disabled={!/^\d{6}$/.test(code.trim())}>Verify and enable</Button></>}>
        {setup && (
          <ol className="space-y-4">
            <li>
              <p className="text-[13px] font-medium text-slate-200">1. Add an account manually in your authenticator app</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">RevCheck does not render a QR code in this build. Choose “Enter a setup key” or “Enter manually” in your app, then paste the secret below.</p>
              <div className="mt-2 flex items-center gap-2 border border-white/[0.08] bg-white/[0.02] px-3 py-2">
                <code className="min-w-0 flex-1 break-all font-mono text-[13px] tracking-wider text-slate-100">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
                <CopyButton text={setup.secret} />
              </div>
            </li>
            <li>
              <p className="text-[13px] font-medium text-slate-200">2. Or open the provisioning link</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">Apps that accept <span className="font-mono text-slate-400">otpauth://</span> links can import the key directly.</p>
              <div className="mt-2 flex items-center gap-2 border border-white/[0.08] bg-white/[0.02] px-3 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-slate-400" title={setup.otpauthUrl}>{setup.otpauthUrl}</code>
                <CopyButton text={setup.otpauthUrl} />
              </div>
            </li>
            <li>
              <Field label="3. Enter the six-digit code from the app" required>
                <Input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123 456" autoComplete="one-time-code" autoFocus className="font-mono text-[16px] tracking-[0.4em]" />
              </Field>
            </li>
          </ol>
        )}
      </Modal>

      <Modal open={disabling} onClose={() => setDisabling(false)} title="Disable two-factor" description="Your account will be protected by your password only."
        footer={<><Button variant="secondary" onClick={() => setDisabling(false)}>Keep enabled</Button><Button variant="danger" onClick={() => void finishDisable()} loading={disable.loading} disabled={!/^\d{6}$/.test(code.trim())}>Disable two-factor</Button></>}>
        <Field label="Confirm with a code from your authenticator" required>
          <Input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123 456" autoComplete="one-time-code" autoFocus className="font-mono text-[16px] tracking-[0.4em]" />
        </Field>
      </Modal>
    </SectionCard>
  );
}

// ─── Sessions ───────────────────────────────────────────────────────────────

function SessionsCard({ rows, loading, error, refetch }: { rows: Session[] | undefined; loading: boolean; error: string | null; refetch: () => void }) {
  const [revoking, setRevoking] = useState<Session | null>(null);
  const revoke = useAction((s: Session) => api.del<null>(`/auth/sessions/${s.id}`), {
    success: 'Session revoked. That device will need to sign in again.', invalidate: ['sessions'],
  });
  const other = (rows ?? []).filter((s) => !s.current).length;

  const columns: Array<Column<Session>> = [
    {
      key: 'deviceInfo', header: 'Device', render: (s) => (
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-medium text-slate-100">
            {/curl|python|node|postman|insomnia|java/i.test(s.deviceInfo) ? <Laptop className="h-3.5 w-3.5 text-slate-500" /> : <MonitorSmartphone className="h-3.5 w-3.5 text-slate-500" />}
            {describeDevice(s.deviceInfo)}
            {s.current && <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">This session</Badge>}
          </p>
          <p className="truncate text-[12px] text-slate-500" title={s.deviceInfo}>{s.ipAddress} · signed in {fmtDateTime(s.createdAt)}</p>
        </div>
      ),
    },
    { key: 'lastUsedAt', header: 'Last active', render: (s) => <span title={fmtDateTime(s.lastUsedAt)}>{fmtAgo(s.lastUsedAt)}</span> },
    { key: 'expiresAt', header: 'Expires', render: (s) => <span title={fmtDateTime(s.expiresAt)}>{fmtDate(s.expiresAt)}</span> },
    {
      key: 'actions', header: '', align: 'right', render: (s) => (
        <Button size="sm" variant="ghost" disabled={s.current} onClick={() => setRevoking(s)} title={s.current ? 'Use Sign out in the account menu to end this session' : 'Revoke this session'}><LogOut className="h-3.5 w-3.5" />Revoke</Button>
      ),
    },
  ];

  return (
    <SectionCard title="Active sessions" subtitle={rows ? `${rows.length} device${rows.length === 1 ? '' : 's'} signed in · ${other} other than this one` : 'Devices currently signed in to your account'} flush>
      <div className="px-6">
        {error ? <ErrorState message={error} onRetry={refetch} /> : !rows ? <LoadingBlock label="Loading sessions…" /> : (
          <DataTable columns={columns} rows={rows} loading={loading && !rows} dense emptyTitle="No active sessions." emptyDescription="This cannot normally happen while you are signed in — refresh the page." />
        )}
      </div>
      <ConfirmDialog
        open={Boolean(revoking)} title="Revoke session" confirmLabel="Revoke" loading={revoke.loading}
        message={revoking ? `Sign out ${describeDevice(revoking.deviceInfo)} (${revoking.ipAddress})? The device will need to sign in again.` : ''}
        onConfirm={async () => { if (await revoke.run(revoking!) !== undefined) setRevoking(null); }}
        onCancel={() => setRevoking(null)}
      />
    </SectionCard>
  );
}
