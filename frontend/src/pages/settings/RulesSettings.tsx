import { choices } from '../../lib/industries';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Pencil, ShieldCheck, SlidersHorizontal, Workflow } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth, can } from '../../stores/auth';
import { useAction } from '../../hooks/useAction';
import {
  Badge, Button, ConfirmDialog, Crumb, Drawer, ErrorState, Field, Input, LoadingBlock, PageHeader, SectionCard, Select,
  SeverityBadge, StatCard, Textarea, Toggle,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { CATEGORY_COLOR } from '../../components/ChartKit';
import { fmtNum, titleCaseRole } from '../../lib/format';

// ─── Types (verified against VerificationController + live responses) ────────

interface BusinessRule {
  id: string; code: string; name: string; category: string; description?: string; fieldName?: string; operator?: string;
  thresholdValue?: number | string; tolerancePct?: number | string; severity: string; approverRole?: string; departmentCode?: string; active: boolean;
}
interface RuleTemplate {
  code: string; name: string; category: string; description: string; fieldName: string; operator: string;
  thresholdValue?: number | null; tolerancePct?: number | null; severity: string; approverRole: string; departmentCode: string; isActive: boolean;
}
interface Department { id: string; code: string; name: string }

/** Price-variance tolerance the backend template applies per industry (BusinessRuleService.industryTolerance). */
const TEMPLATE_PRICE_TOLERANCE: Record<string, string> = { AUTOMOTIVE_COMPONENTS: '0.25', ELECTRICAL_COMPONENTS: '0.25', PACKAGING_MANUFACTURERS: '0.25', INDUSTRIAL_DISTRIBUTION: '0.25', ELECTRONICS_MANUFACTURING: '0.25', TEXTILE_EXPORTERS: '1.00', FURNITURE_MANUFACTURING: '1.00' };
const CATEGORY_ORDER = ['COMMERCIAL', 'TECHNICAL', 'OPERATIONAL', 'FINANCIAL'];
const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATION'];
const APPROVER_ROLES = ['OWNER', 'ADMIN', 'SALES_MANAGER', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'QUALITY_ENGINEER', 'FINANCE_MANAGER', 'PROCUREMENT_MANAGER', 'REVIEWER', 'AUDITOR'];
const OPERATOR_SYMBOL: Record<string, string> = { GT: '>', GTE: '≥', LT: '<', LTE: '≤', EQ: '=', NEQ: '≠', CHANGED: '≠', REQUIRED: '✓', MATCHES: '≈' };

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

const num = (v?: number | string | null) => (v === undefined || v === null || v === '' ? null : Number(v));

export default function RulesSettings() {
  const { user } = useAuth();
  const writable = can(user?.permissions, 'rules:write');
  const rules = useQuery({ queryKey: ['business-rules'], queryFn: () => api.get<BusinessRule[]>('/business-rules') });
  const defaults = useQuery({ queryKey: ['business-rules', 'defaults'], queryFn: () => api.get<RuleTemplate[]>('/business-rules/defaults') });
  const deps = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Department[]>('/organization/departments') });
  const rows = rules.data?.data;
  const templates = defaults.data?.data ?? [];

  const [industry, setIndustry] = useState(user?.organization?.industry ?? 'PRECISION_MANUFACTURING');
  const [confirmTemplate, setConfirmTemplate] = useState(false);
  const [showCatalogue, setShowCatalogue] = useState(false);
  const [editing, setEditing] = useState<BusinessRule | null>(null);

  const applyTemplate = useAction((ind: string) => api.post<BusinessRule[]>(`/business-rules/industry-template/${encodeURIComponent(ind)}`, {}), {
    success: 'Industry template applied. Missing default rules were created and template thresholds reset.', invalidate: ['business-rules'],
    onError: () => setConfirmTemplate(false),
  });
  const toggle = useAction((r: BusinessRule) => api.post<BusinessRule>(`/business-rules/${r.id}/toggle`, { active: !r.active }), {
    success: (r) => `${r.name} ${r.active ? 'activated' : 'deactivated'}.`, invalidate: ['business-rules'],
  });

  const grouped = useMemo(() => {
    const cats = [...CATEGORY_ORDER, ...[...new Set((rows ?? []).map((r) => r.category))].filter((c) => !CATEGORY_ORDER.includes(c))];
    return cats.map((c) => [c, (rows ?? []).filter((r) => r.category === c)] as const).filter(([, list]) => list.length > 0);
  }, [rows]);
  const configuredCodes = useMemo(() => new Set((rows ?? []).map((r) => r.code)), [rows]);
  const activeCount = (rows ?? []).filter((r) => r.active).length;

  const departmentCodes = useMemo(() => {
    const set = new Set((deps.data?.data ?? []).map((d) => d.code));
    (rows ?? []).forEach((r) => { if (r.departmentCode) set.add(r.departmentCode); });
    return [...set].sort();
  }, [deps.data, rows]);

  return (
    <div>
      <PageHeader
        title="Business Rules"
        subtitle="Rules decide which differences between a purchase order and its quotation become findings, how severe they are, and who must approve them."
        breadcrumb={<Crumb><Link to="/settings" className="hover:text-slate-200">Settings</Link></Crumb>}
        actions={writable ? (
          <>
            <Select value={industry} onChange={(e) => setIndustry(e.target.value)} className="w-auto min-w-[220px]" aria-label="Industry template">
              {choices(user?.organization?.industry).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            <Button variant="secondary" onClick={() => setConfirmTemplate(true)}><Workflow className="h-4 w-4" />Apply industry template</Button>
          </>
        ) : undefined}
      />
      <SettingsNav active="/settings/rules" />

      {!writable && (
        <div className="mb-4 flex items-center gap-2.5 border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-[12.5px] text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500" />
          You have read-only access. Only owners and admins can change rules or apply templates.
        </div>
      )}

      {rules.error ? <ErrorState message={rules.error.message} onRetry={() => void rules.refetch()} /> : !rows ? <LoadingBlock label="Loading rules…" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Rules configured" value={fmtNum(rows.length)} sub={`${templates.length} in the default catalogue`} icon={<Workflow className="h-4 w-4" />} />
            <StatCard label="Active rules" value={fmtNum(activeCount)} sub={`${rows.length - activeCount} switched off`} tone={activeCount ? 'success' : 'warning'} icon={<CheckCircle2 className="h-4 w-4" />} />
            <StatCard label="Critical rules" value={fmtNum(rows.filter((r) => r.severity === 'CRITICAL').length)} sub="Block or escalate until approved" tone="danger" icon={<SlidersHorizontal className="h-4 w-4" />} />
            <StatCard label="Industry" value={<span className="text-[15px]">{choices(user?.organization?.industry).find(([v]) => v === user?.organization?.industry)?.[1].replace(/^(\w+).*$/, '$1') ?? user?.organization?.industry ?? '—'}</span>} sub={`Template price tolerance ${(TEMPLATE_PRICE_TOLERANCE[user?.organization?.industry ?? ''] ?? '0.5')}%`} />
          </div>

          <div className="mt-4 space-y-4">
            {grouped.map(([category, list]) => (
              <SectionCard key={category} title={<span className="flex items-center gap-2.5"><span className="h-2.5 w-2.5" style={{ background: CATEGORY_COLOR[category] ?? '#94a3b8' }} />{category === 'FINANCIAL' ? 'Financial' : category.charAt(0) + category.slice(1).toLowerCase()} rules</span>}
                subtitle={`${list.filter((r) => r.active).length} of ${list.length} active`} flush
                actions={<Badge className="bg-white/[0.04] text-slate-400 ring-white/10">{list.length} rules</Badge>}>
                <RuleTable rows={list} writable={writable} onEdit={setEditing} onToggle={(r) => void toggle.run(r)} toggling={toggle.loading} />
              </SectionCard>
            ))}
          </div>

          <SectionCard className="mt-4" title="Default rule catalogue" subtitle="The rule set RevCheck ships with. Applying an industry template creates any of these that your organisation is missing."
            actions={<Button size="sm" variant="secondary" onClick={() => setShowCatalogue((v) => !v)}>{showCatalogue ? 'Hide catalogue' : `Show catalogue (${templates.length})`}</Button>}>
            {showCatalogue && (defaults.error ? <ErrorState message={defaults.error.message} onRetry={() => void defaults.refetch()} /> : !templates.length ? <LoadingBlock label="Loading catalogue…" /> : (
              <DataTable dense
                columns={[
                  { key: 'name', header: 'Rule', render: (t) => (<div className="min-w-0"><p className="font-medium text-slate-100">{t.name}</p><p className="font-mono text-[11.5px] text-slate-500">{t.code}</p></div>) },
                  { key: 'category', header: 'Category', render: (t) => <Badge className={t.category === 'COMMERCIAL' ? 'bg-brand-500/10 text-brand-300 ring-brand-400/25' : t.category === 'TECHNICAL' ? 'bg-cyan-500/10 text-cyan-300 ring-cyan-400/25' : t.category === 'OPERATIONAL' ? 'bg-amber-500/10 text-amber-300 ring-amber-400/25' : 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25'}>{t.category.toLowerCase()}</Badge> },
                  { key: 'field', header: 'Field · operator', render: (t) => <span className="font-mono text-[12px] text-slate-300">{t.fieldName} {OPERATOR_SYMBOL[t.operator] ?? ''} <span className="text-slate-500">{t.operator}</span></span> },
                  { key: 'tolerancePct', header: 'Default limits', render: (t) => <span className="tabular">{t.tolerancePct != null ? `tolerance ${t.tolerancePct}%` : t.thresholdValue != null ? `threshold ${t.thresholdValue}` : '—'}</span> },
                  { key: 'severity', header: 'Severity', render: (t) => <SeverityBadge severity={t.severity} /> },
                  { key: 'approverRole', header: 'Approver', render: (t) => <span className="text-slate-300">{titleCaseRole(t.approverRole)} <span className="text-slate-500">· {t.departmentCode.toLowerCase()}</span></span> },
                  { key: 'status', header: 'In your rule set', render: (t) => (configuredCodes.has(t.code) ? <Badge className="bg-emerald-500/10 text-emerald-300 ring-emerald-400/25"><CheckCircle2 className="h-3 w-3" />Configured</Badge> : <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">Missing</Badge>) },
                ]}
                rows={templates.map((t) => ({ ...t, id: t.code }))}
              />
            ))}
          </SectionCard>
        </>
      )}

      <ConfirmDialog
        open={confirmTemplate} title="Apply industry template" confirmLabel="Apply template" tone="primary" loading={applyTemplate.loading}
        message={`Apply the ${choices(user?.organization?.industry).find(([v]) => v === industry)?.[1].toLowerCase() ?? industry.toLowerCase()} template? Rules you do not have yet are created from the catalogue, and template limits are reset: the unit-price variance tolerance becomes ${TEMPLATE_PRICE_TOLERANCE[industry] ?? '0.5'}%${TEMPLATE_PRICE_TOLERANCE[industry] === undefined ? ' (the default)' : ''}. Names, severities and approvers you have customised are kept.`}
        onConfirm={async () => { if (await applyTemplate.run(industry) !== undefined) setConfirmTemplate(false); }}
        onCancel={() => setConfirmTemplate(false)}
      />

      {editing && (
        <RuleDrawer rule={editing} departmentCodes={departmentCodes} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

// ─── Category table ─────────────────────────────────────────────────────────

function RuleTable({ rows, writable, onEdit, onToggle, toggling }: {
  rows: BusinessRule[]; writable: boolean; onEdit: (r: BusinessRule) => void; onToggle: (r: BusinessRule) => void; toggling: boolean;
}) {
  const columns: Array<Column<BusinessRule>> = [
    {
      key: 'name', header: 'Rule', render: (r) => (
        <div className="min-w-0 max-w-md">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-100">{r.name}</span>
            <span className="font-mono text-[11px] text-slate-500">{r.code}</span>
          </div>
          <p className="mt-0.5 whitespace-normal text-[12px] leading-snug text-slate-500">{r.description ?? 'No description.'}</p>
        </div>
      ),
    },
    { key: 'operator', header: 'Field · operator', render: (r) => <span className="font-mono text-[12px] text-slate-300">{r.fieldName ?? '—'} {OPERATOR_SYMBOL[r.operator ?? ''] ?? ''} <span className="text-slate-500">{r.operator ?? ''}</span></span> },
    { key: 'limits', header: 'Limits', render: (r) => <span className="tabular text-slate-300">{r.tolerancePct != null ? `tolerance ${r.tolerancePct}%${Number(r.thresholdValue)>0 ? ' or '+r.thresholdValue : ''}` : r.thresholdValue != null ? `threshold ${r.thresholdValue}` : <span className="text-slate-600">—</span>}</span> },
    { key: 'severity', header: 'Severity', render: (r) => <SeverityBadge severity={r.severity} /> },
    { key: 'approverRole', header: 'Approver', render: (r) => <span className="text-slate-300">{titleCaseRole(r.approverRole)}</span> },
    { key: 'departmentCode', header: 'Department', render: (r) => <span className="font-mono text-[12px] text-slate-400">{r.departmentCode ?? '—'}</span> },
    {
      key: 'active', header: 'Active', render: (r) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <Toggle checked={r.active} onChange={() => onToggle(r)} disabled={!writable || toggling} label={`${r.name} active`} />
          <span className={`text-[12px] ${r.active ? 'text-slate-400' : 'text-slate-600'}`}>{r.active ? 'On' : 'Off'}</span>
        </div>
      ),
    },
    ...(writable ? [{ key: 'edit', header: '', align: 'right' as const, render: (r: BusinessRule) => <Button size="sm" variant="ghost" onClick={() => onEdit(r)}><Pencil className="h-3.5 w-3.5" />Edit</Button> }] : []),
  ];
  return <DataTable columns={columns} rows={rows} dense rowClassName={(r) => (r.active ? '' : 'opacity-60')} />;
}

// ─── Edit drawer ────────────────────────────────────────────────────────────

function RuleDrawer({ rule, departmentCodes, onClose }: { rule: BusinessRule; departmentCodes: string[]; onClose: () => void }) {
  const [form, setForm] = useState({
    name: rule.name, description: rule.description ?? '', severity: rule.severity, approverRole: rule.approverRole ?? '',
    departmentCode: rule.departmentCode ?? '', thresholdValue: rule.thresholdValue == null ? '' : String(rule.thresholdValue),
    tolerancePct: rule.tolerancePct == null ? '' : String(rule.tolerancePct), active: rule.active,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  const save = useAction((b: Record<string, unknown>) => api.put<BusinessRule>(`/business-rules/${rule.id}`, b), {
    success: 'Rule updated.', invalidate: ['business-rules'],
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Name is required.';
    if (rule.code === 'PRICE_VARIANCE' && (Number(form.thresholdValue) < 0 || Number(form.tolerancePct) < 0)) errs.thresholdValue = 'Use non-negative limits.';
    if (form.thresholdValue !== '' && Number.isNaN(Number(form.thresholdValue))) errs.thresholdValue = 'Enter a number.';
    if (form.tolerancePct !== '' && (Number.isNaN(Number(form.tolerancePct)) || Number(form.tolerancePct) < 0)) errs.tolerancePct = 'Enter a positive number.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body: Record<string, unknown> = {
      name: form.name.trim(), description: form.description.trim(), severity: form.severity, approverRole: form.approverRole || null,
      departmentCode: form.departmentCode.trim() || null, isActive: form.active,
    };
    // Blank numeric fields are omitted: the API only overwrites limits that are present in the request.
    if (form.thresholdValue !== '') body.thresholdValue = Number(form.thresholdValue);
    if (form.tolerancePct !== '') body.tolerancePct = Number(form.tolerancePct);
    if (await save.run(body) !== undefined) onClose();
  };

  return (
    <Drawer open onClose={onClose} title="Edit rule" subtitle={<span className="font-mono text-[12px]">{rule.code} · {rule.category.toLowerCase()}</span>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-4">
          <div><p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">Field</p><p className="mt-1 font-mono text-[13px] text-slate-200">{rule.fieldName ?? '—'}</p></div>
          <div><p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">Operator</p><p className="mt-1 font-mono text-[13px] text-slate-200">{OPERATOR_SYMBOL[rule.operator ?? ''] ?? ''} {rule.operator ?? '—'}</p></div>
        </div>
        <Field label="Name" required error={errors.name}><Input value={form.name} onChange={set('name')} /></Field>
        <Field label="Description"><Textarea value={form.description} onChange={set('description')} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Severity" hint="Severity drives SLA and escalation."><Select value={form.severity} onChange={set('severity')}>{SEVERITIES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}</Select></Field>
          <Field label="Approver role"><Select value={form.approverRole} onChange={set('approverRole')}><option value="">None</option>{APPROVER_ROLES.map((r) => <option key={r} value={r}>{r === 'OWNER' ? 'Owner' : titleCaseRole(r)}</option>)}</Select></Field>
          <Field label="Department code" hint="Routes findings to a team. Codes match your departments."><Input value={form.departmentCode} onChange={set('departmentCode')} list="rule-department-codes" placeholder="SALES" /><datalist id="rule-department-codes">{departmentCodes.map((c) => <option key={c} value={c} />)}</datalist></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={rule.code === 'PRICE_VARIANCE' ? 'Line amount alert' : 'Threshold'} error={errors.thresholdValue} hint={rule.code === 'PRICE_VARIANCE' ? 'Flag this amount or more in the order currency, even within tolerance. Enter 0 to disable.' : 'Blank keeps current.'}><Input type="number" step="any" value={form.thresholdValue} onChange={set('thresholdValue')} /></Field>
            <Field label="Tolerance %" error={errors.tolerancePct} hint="Blank keeps current."><Input type="number" step="any" min={0} value={form.tolerancePct} onChange={set('tolerancePct')} /></Field>
          </div>
        </div>
        <div className="flex items-center justify-between border border-white/[0.08] bg-white/[0.02] px-4 py-3">
          <div><p className="text-[13px] font-medium text-slate-200">Rule is active</p><p className="text-[12px] text-slate-500">Inactive rules are kept but produce no findings.</p></div>
          <Toggle checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label="Rule active" />
        </div>
        <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.loading}>Save rule</Button>
        </div>
      </form>
    </Drawer>
  );
}
