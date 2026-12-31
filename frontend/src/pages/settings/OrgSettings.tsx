import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, Coins, Factory, Globe2, Save, ShieldCheck } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth, can } from '../../stores/auth';
import { useAction } from '../../hooks/useAction';
import { Badge, Button, Crumb, ErrorState, Field, Input, KeyValue, LoadingBlock, PageHeader, ProgressBar, SectionCard, Select, StatCard } from '../../components/ui';
import { fmtDate, fmtNum, fmtPct } from '../../lib/format';

// ─── Types (verified against OrganizationController + live responses) ─────────

interface Organization {
  id: string; name: string; slug: string; industry: string; country?: string; currency: string; timezone: string;
  defaultProfitMarginPct: number | string; employeeCount?: string; monthlyOrderVolume?: string; erpSoftware?: string; accountingSoftware?: string;
  approvalHierarchy: string; onboardingStep: string; onboardingCompletedAt?: string; demo?: boolean;
}
interface OrgUpdate {
  name: string; industry: string; country: string; currency: string; timezone: string; defaultProfitMarginPct: number;
  employeeCount: string; monthlyOrderVolume: string; erpSoftware: string; accountingSoftware: string; approvalHierarchy: string;
}
interface Usage { period: string; ordersUsed: number; ordersIncluded: number; plan: string; utilizationPct: number | null }

const INDUSTRIES: Array<[string, string]> = [
  ['PRECISION_MANUFACTURING', 'Precision manufacturing'], ['METAL_FABRICATION', 'Metal fabrication'], ['INDUSTRIAL_MACHINERY', 'Industrial machinery'],
  ['ELECTRICAL_COMPONENTS', 'Electrical components'], ['AUTOMOTIVE_COMPONENTS', 'Automotive components'], ['ELECTRONICS_MANUFACTURING', 'Electronics manufacturing'],
  ['INDUSTRIAL_DISTRIBUTION', 'Industrial distribution'], ['TEXTILE_EXPORTERS', 'Textile exporters'], ['PACKAGING_MANUFACTURERS', 'Packaging manufacturers'],
  ['FURNITURE_MANUFACTURING', 'Furniture manufacturing'],
];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'];
const TIMEZONES = [
  'Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Jakarta',
  'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Amsterdam', 'Europe/Milan', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'America/Sao_Paulo', 'Africa/Johannesburg', 'Australia/Sydney', 'Pacific/Auckland', 'UTC',
];
const EMPLOYEE_BANDS = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];
const VOLUME_BANDS = ['<20', '20-100', '100-200', '200-500', '500-1000', '1000+'];

function SettingsNav({ active }: { active: string }) {
  const items: Array<[string, string]> = [['/settings', 'Organisation'], ['/settings/team', 'Team'], ['/settings/rules', 'Rules'], ['/settings/profile', 'Profile'], ['/settings/subscription', 'Subscription']];
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-white/[0.09]">
      {items.map(([to, label]) => (
        <Link key={to} to={to} className={`-mb-px border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition ${to === active ? 'border-brand-500 text-slate-50' : 'border-transparent text-slate-500 hover:border-white/25 hover:text-slate-200'}`}>{label}</Link>
      ))}
    </div>
  );
}

export default function OrgSettings() {
  const { user } = useAuth();
  const writable = can(user?.permissions, 'settings:write');
  const org = useQuery({ queryKey: ['organization'], queryFn: () => api.get<Organization>('/organization') });
  const usage = useQuery({ queryKey: ['organization', 'usage'], queryFn: () => api.get<Usage>('/organization/usage') });
  const u = usage.data?.data;
  const o = org.data?.data;

  return (
    <div>
      <PageHeader
        title="Organization Settings"
        subtitle="Organisation details, commercial defaults and the working context used across quotes, orders and reports."
        breadcrumb={<Crumb><Link to="/settings" className="hover:text-slate-200">Settings</Link></Crumb>}
      />
      <SettingsNav active="/settings" />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          {org.error ? <ErrorState message={org.error.message} onRetry={() => void org.refetch()} /> : !o ? <LoadingBlock label="Loading organisation…" /> : <OrgForm key={o.id} org={o} writable={writable} />}
        </div>

        <div className="space-y-4">
          <SectionCard title="Plan usage" subtitle={u ? `Billing period ${u.period === 'TOTAL' ? 'since you started' : u.period}` : 'Orders analysed this period'} actions={<Link to="/settings/subscription" className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-300 hover:text-brand-200">Subscription <ArrowRight className="h-3 w-3" /></Link>}>
            {usage.error ? <ErrorState message={usage.error.message} onRetry={() => void usage.refetch()} /> : !u ? <LoadingBlock /> : (
              <div className="space-y-4">
                <KeyValue columns={1} items={[
                  { label: 'Current plan', value: <span className="flex items-center gap-2"><Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">{u.plan ? u.plan.charAt(0) + u.plan.slice(1).toLowerCase() : 'No plan'}</Badge></span> },
                  { label: 'Orders analysed', value: <span className="tabular">{fmtNum(u.ordersUsed)}{u.ordersIncluded > 0 ? <span className="font-normal text-slate-500"> of {fmtNum(u.ordersIncluded)}</span> : <span className="font-normal text-slate-500"> · unlimited plan</span>}</span> },
                ]} />
                {u.utilizationPct === null || u.ordersIncluded === 0 ? (
                  <p className="text-[12.5px] text-slate-500">Your plan has no monthly order cap.</p>
                ) : (
                  <>
                    <ProgressBar value={u.utilizationPct ?? 0} tone={u.utilizationPct >= 100 ? 'danger' : u.utilizationPct >= 80 ? 'warning' : 'brand'} label={fmtPct(u.utilizationPct, 1)} />
                    <p className="text-[12px] text-slate-500">{u.utilizationPct >= 100 ? 'You have reached your plan limit. Upgrade to analyse more orders this period.' : `${fmtNum(Math.max(0, u.ordersIncluded - u.ordersUsed))} orders remaining ${u.period === 'TOTAL' ? 'on your evaluation plan' : 'this period'}.`}</p>
                  </>
                )}
              </div>
            )}
          </SectionCard>

          {o && (
            <SectionCard title="Onboarding">
              <KeyValue columns={1} items={[
                { label: 'Status', value: o.onboardingCompletedAt ? <span className="flex items-center gap-2 text-emerald-300"><ShieldCheck className="h-4 w-4" />Completed on {fmtDate(o.onboardingCompletedAt)}</span> : <span className="text-amber-300">In progress · step {o.onboardingStep.toLowerCase().replace(/_/g, ' ')}</span> },
                { label: 'Workspace type', value: o.demo ? <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">Demonstration data</Badge> : 'Live organisation' },
              ]} />
              <Link to="/onboarding" className="mt-4 inline-flex items-center gap-1 text-[12px] font-medium text-brand-300 hover:text-brand-200">Open onboarding checklist <ArrowRight className="h-3 w-3" /></Link>
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Editable form ──────────────────────────────────────────────────────────

function OrgForm({ org, writable }: { org: Organization; writable: boolean }) {
  const { refreshUser } = useAuth();
  const initial = {
    name: org.name, industry: org.industry, country: org.country ?? '', currency: org.currency, timezone: org.timezone,
    defaultProfitMarginPct: String(org.defaultProfitMarginPct), employeeCount: org.employeeCount ?? '', monthlyOrderVolume: org.monthlyOrderVolume ?? '',
    erpSoftware: org.erpSoftware ?? '', accountingSoftware: org.accountingSoftware ?? '',
  };
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = Object.keys(initial).some((k) => (form as Record<string, string>)[k] !== (initial as Record<string, string>)[k]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const save = useAction((b: OrgUpdate) => api.put<Organization>('/organization', b), {
    success: 'Organisation settings saved.', invalidate: ['organization'],
    onError: () => setErrors({}),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Organisation name is required.';
    const margin = Number(form.defaultProfitMarginPct);
    if (form.defaultProfitMarginPct === '' || Number.isNaN(margin)) errs.defaultProfitMarginPct = 'Enter a percentage.';
    else if (margin < 0 || margin > 100) errs.defaultProfitMarginPct = 'Use a value between 0 and 100.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const ok = await save.run({
      name: form.name.trim(), industry: form.industry, country: form.country.trim(), currency: form.currency, timezone: form.timezone,
      defaultProfitMarginPct: margin, employeeCount: form.employeeCount.trim(), monthlyOrderVolume: form.monthlyOrderVolume.trim(),
      erpSoftware: form.erpSoftware.trim(), accountingSoftware: form.accountingSoftware.trim(), approvalHierarchy: org.approvalHierarchy,
    });
    if (ok !== undefined) {
      await refreshUser();
    }
  };

  const inputProps = (k: keyof typeof form) => ({ value: form[k], onChange: set(k), disabled: !writable });

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {!writable && (
        <div className="flex items-center gap-2.5 border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-[12.5px] text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500" />
          You have read-only access. Only owners and admins can change organisation settings.
        </div>
      )}

      <SectionCard title={<span className="flex items-center gap-2"><Building2 className="h-4 w-4 text-slate-500" />Organisation profile</span>} subtitle="Shown on reports and used to tailor verification rules.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field label="Organisation name" required error={errors.name}><Input {...inputProps('name')} autoComplete="organization" /></Field>
          <Field label="URL identifier" hint="Fixed when the organisation was created."><Input value={org.slug} disabled className="font-mono text-[12.5px]" readOnly /></Field>
          <Field label="Industry" hint="Determines which rule template fits best."><Select {...inputProps('industry')}>{INDUSTRIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          <Field label="Country"><Input {...inputProps('country')} autoComplete="country-name" /></Field>
        </div>
      </SectionCard>

      <SectionCard title={<span className="flex items-center gap-2"><Coins className="h-4 w-4 text-slate-500" />Commercial defaults</span>} subtitle="Applied to new quotations and to financial exposure calculations.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field label="Default profit margin" required error={errors.defaultProfitMarginPct} hint="Target gross margin used by the margin-below-target rule.">
            <div className="relative"><Input type="number" min={0} max={100} step="0.5" {...inputProps('defaultProfitMarginPct')} className="pr-8" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-slate-500">%</span></div>
          </Field>
          <Field label="Reporting currency" hint="Used for every amount in RevCheck."><Select {...inputProps('currency')}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
        </div>
      </SectionCard>

      <SectionCard title={<span className="flex items-center gap-2"><Factory className="h-4 w-4 text-slate-500" />Working context</span>} subtitle="Helps RevCheck size plans and prioritise connectors.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field label="Time zone" hint="Used for delivery dates and report periods."><Select {...inputProps('timezone')}>{!TIMEZONES.includes(form.timezone) && <option value={form.timezone}>{form.timezone}</option>}{TIMEZONES.map((t) => <option key={t} value={t}>{t}</option>)}</Select></Field>
          <Field label="Employees"><Input {...inputProps('employeeCount')} list="org-employee-bands" placeholder="51-200" /><datalist id="org-employee-bands">{EMPLOYEE_BANDS.map((b) => <option key={b} value={b} />)}</datalist></Field>
          <Field label="Monthly order volume"><Input {...inputProps('monthlyOrderVolume')} list="org-volume-bands" placeholder="200-500" /><datalist id="org-volume-bands">{VOLUME_BANDS.map((b) => <option key={b} value={b} />)}</datalist></Field>
          <Field label="ERP software" hint="e.g. TallyPrime, SAP B1, Odoo"><Input {...inputProps('erpSoftware')} /></Field>
          <Field label="Accounting software"><Input {...inputProps('accountingSoftware')} /></Field>
          <div>
            <p className="label">Approval routing</p>
            <div className="flex items-center gap-2 border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-[13px] text-slate-300"><Globe2 className="h-4 w-4 text-slate-500" />Role-based <span className="text-[11.5px] text-slate-500">· the only mode available in this release</span></div>
          </div>
        </div>
      </SectionCard>

      {writable && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
          <p className="text-[12px] text-slate-500">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</p>
          <Button type="submit" loading={save.loading} disabled={!dirty}><Save className="h-4 w-4" />Save changes</Button>
        </div>
      )}
    </form>
  );
}
