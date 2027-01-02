import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, Eye, KeyRound, Plug, Plus, RefreshCw, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth, can } from '../stores/auth';
import { useAction } from '../hooks/useAction';
import { Badge, Button, ConfirmDialog, CopyButton, Drawer, ErrorState, Field, Input, LoadingBlock, Modal, PageHeader, Select, StatusBadge, Tab, Tabs, Toggle } from '../components/ui';
import { DataTable, SearchInput, type Column } from '../components/DataTable';
import { fmtAgo, fmtDateTime, humanize, titleCaseRole } from '../lib/format';

// ─── Types (verified against IntegrationController / IntegrationService / entities) ───

interface Integration { id: string; type: string; name: string; config: Record<string, unknown> | null; status: string; lastSyncAt?: string; createdAt: string }
interface Webhook { id: string; url: string; events: string[]; isActive: boolean; secretPreview: string; createdAt: string }
interface Delivery { id: string; endpointId: string; event: string; payload: unknown; status: string; attempts: number; responseCode?: number | null; errorMessage?: string; nextRetryAt?: string; deliveredAt?: string; createdAt: string }
interface SyncRecord { id: string; integrationId: string; direction: string; entityType: string; externalId?: string; status: string; itemsProcessed: number; errorMessage?: string; createdAt: string }

/** Integration types accepted by the backend. Only REST_IMPORT has a working import path today. */
const TYPES = ['WEBHOOK', 'REST_IMPORT', 'ODOO', 'ERPNEXT', 'OUTLOOK', 'GMAIL', 'ZOHO', 'TALLY', 'MRPEASY', 'SAP', 'NETSUITE', 'D365'];
const AVAILABLE_TYPES = ['REST_IMPORT'];
const SECRET_KEY = /key|secret|password|token|auth|bearer|credential|private/i;
const MASK = '••••••••';

/** RevCheck field → JSON path presets for the generic REST import (field names verified in IntegrationService.importRest). */
const FIELD_PRESETS: Record<string, Array<[string, string]>> = {
  CUSTOMERS: [['name', 'name'], ['code', 'ref'], ['email', 'email'], ['phone', 'phone'], ['currency', 'currency']],
  PRODUCTS: [['code', 'default_code'], ['name', 'name'], ['category', 'categ_id'], ['unit', 'uom_id'], ['standardCost', 'standard_price']],
};

const maskValue = (key: string, value: unknown): string => (SECRET_KEY.test(key) ? MASK : typeof value === 'string' ? value : value === null || value === undefined ? '' : JSON.stringify(value));
const eventsOf = (w: Webhook) => (Array.isArray(w.events) ? w.events : []);

export default function Integrations() {
  const { user } = useAuth();
  const writable = can(user?.permissions, 'integrations:write');
  const [tab, setTab] = useState('integrations');

  const integrations = useQuery({ queryKey: ['integrations'], queryFn: () => api.get<Integration[]>('/integrations') });
  const webhooks = useQuery({ queryKey: ['integrations', 'webhooks'], queryFn: () => api.get<Webhook[]>('/integrations/webhooks') });
  const deliveries = useQuery({ queryKey: ['integrations', 'webhooks', 'deliveries'], queryFn: () => api.get<Delivery[]>('/integrations/webhooks/deliveries') });
  const syncs = useQuery({ queryKey: ['integrations', 'sync-records'], queryFn: () => api.get<SyncRecord[]>('/integrations/sync-records') });
  const list = integrations.data?.data;

  return (
    <div>
      <PageHeader
        title="Integrations"
        subtitle="Import customers and products, or send signed events to approved HTTPS hosts."
      />
      <Tabs value={tab} onChange={setTab}>
        <Tab id="integrations" label="Integrations" count={list?.length} />
        <Tab id="webhooks" label="Webhooks" count={webhooks.data?.data?.length} />
        <Tab id="syncs" label="Sync records" count={syncs.data?.data?.length} />
      </Tabs>
      <div className="mt-4">
        {tab === 'integrations' && <IntegrationsTab rows={list} loading={integrations.isFetching} error={integrations.error?.message ?? null} refetch={() => void integrations.refetch()} writable={writable} />}
        {tab === 'webhooks' && <WebhooksTab rows={webhooks.data?.data} deliveries={deliveries.data?.data} loading={webhooks.isFetching} error={webhooks.error?.message ?? null} deliveriesError={deliveries.error?.message ?? null} refetch={() => { void webhooks.refetch(); void deliveries.refetch(); }} writable={writable} />}
        {tab === 'syncs' && <SyncsTab rows={syncs.data?.data} integrations={list} loading={syncs.isFetching} error={syncs.error?.message ?? null} refetch={() => void syncs.refetch()} />}
      </div>
    </div>
  );
}

// ─── Integrations ───────────────────────────────────────────────────────────

function IntegrationsTab({ rows, loading, error, refetch, writable }: { rows: Integration[] | undefined; loading: boolean; error: string | null; refetch: () => void; writable: boolean }) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState<Integration | null>(null);
  const [deleting, setDeleting] = useState<Integration | null>(null);

  const remove = useAction((i: Integration) => api.del<null>(`/integrations/${i.id}`), { success: `Integration ${deleting?.name ?? ''} deleted.`, invalidate: ['integrations'] });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s || !rows) return rows;
    return rows.filter((i) => `${i.name} ${i.type} ${i.status}`.toLowerCase().includes(s));
  }, [q, rows]);

  const columns: Array<Column<Integration>> = [
    {
      key: 'name', header: 'Integration', render: (i) => (
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-medium text-slate-100"><Plug className="h-3.5 w-3.5 text-slate-500" />{i.name}</p>
          <p className="text-[12px] text-slate-500">Added {fmtAgo(i.createdAt)}{i.lastSyncAt ? ` · last sync ${fmtAgo(i.lastSyncAt)}` : ''}</p>
        </div>
      ),
    },
    {
      key: 'type', header: 'Type', render: (i) => (
        <div className="flex flex-col items-start gap-1">
          <Badge className="bg-white/[0.04] text-slate-300 ring-white/10">{titleCaseRole(i.type)}</Badge>
          {!AVAILABLE_TYPES.includes(i.type) && <span className="text-[11px] text-amber-300">Connector on roadmap</span>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
    {
      key: 'config', header: 'Configuration', render: (i) => (
        <dl className="max-w-sm space-y-0.5">
          {Object.entries(i.config ?? {}).slice(0, 4).map(([k, v]) => (
            <div key={k} className="flex gap-2 text-[12px]"><dt className="font-mono text-slate-500">{k}</dt><dd className={`truncate text-slate-300 ${SECRET_KEY.test(k) ? 'tracking-wider text-slate-500' : ''}`}>{maskValue(k, v)}</dd></div>
          ))}
          {Object.keys(i.config ?? {}).length === 0 && <dt className="text-[12px] text-slate-600">No configuration stored</dt>}
        </dl>
      ),
    },
    ...(writable ? [{
      key: 'actions', header: '', align: 'right' as const, render: (i: Integration) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {i.type === 'REST_IMPORT' && <Button size="sm" variant="ghost" onClick={() => setImporting(i)}><ArrowDownToLine className="h-3.5 w-3.5" />Import now</Button>}
          <Button size="sm" variant="ghost" onClick={() => setDeleting(i)} aria-label={`Delete ${i.name}`}><Trash2 className="h-3.5 w-3.5" />Delete</Button>
        </div>
      ),
    }] : []),
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search integrations…" className="w-full sm:w-72" />
        {writable && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Add integration</Button>}
      </div>
      {error ? <ErrorState message={error} onRetry={refetch} /> : !rows ? <LoadingBlock label="Loading integrations…" /> : (
        <DataTable columns={columns} rows={filtered} loading={loading && !rows} dense
          emptyTitle={q ? 'No integrations match your search.' : 'No integrations configured yet.'}
          emptyDescription={q ? undefined : 'Add a REST import connector to pull customers or products from any JSON endpoint.'}
          emptyAction={!q && writable ? <Button size="sm" onClick={() => setCreating(true)}><Plus className="h-3.5 w-3.5" />Add integration</Button> : undefined} />
      )}
      <div className="mt-4 text-[12px] leading-relaxed text-slate-500">
        <strong className="font-medium text-slate-400">What is available today:</strong> the generic REST import pulls JSON from an approved HTTPS endpoint and creates or updates customers and products using a field map. Native ERP, mailbox and accounting connectors (SAP, NetSuite, Dynamics 365, Tally, Zoho, Odoo, ERPNext, Outlook, Gmail) are roadmap items — you can store their configuration, but RevCheck does not run them yet.
      </div>

      {creating && <IntegrationModal onClose={() => setCreating(false)} />}
      {importing && <ImportModal integration={importing} onClose={() => setImporting(null)} />}
      <ConfirmDialog
        open={Boolean(deleting)} title="Delete integration" confirmLabel="Delete" loading={remove.loading}
        message={deleting ? `Delete ${deleting.name}? Its stored configuration is removed. Sync records are kept for the audit trail.` : ''}
        onConfirm={async () => { if (await remove.run(deleting!) !== undefined) setDeleting(null); }}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

function IntegrationModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ type: 'REST_IMPORT', name: '' });
  const [rows, setRows] = useState<Array<{ key: string; value: string; secret: boolean }>>([{ key: 'baseUrl', value: '', secret: false }]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const setRow = (idx: number, patch: Partial<typeof rows[number]>) => setRows(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  const create = useAction((b: { type: string; name: string; config: Record<string, string> }) => api.post<Integration>('/integrations', b), {
    success: 'Integration created.', invalidate: ['integrations'],
  });

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Give the integration a name.';
    const config: Record<string, string> = {};
    rows.forEach((r) => { if (r.key.trim()) config[r.key.trim()] = r.value; });
    if (Object.keys(config).length === 0) errs.config = 'Add at least one configuration entry.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (await create.run({ type: form.type, name: form.name.trim(), config }) !== undefined) onClose();
  };

  return (
    <Modal open onClose={onClose} title="Add integration" description="Configuration keys containing “key”, “secret”, “password” or “token” are masked by the server before they are ever returned."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={create.loading} onClick={() => void submit()}>Create integration</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Type" required><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <optgroup label="Available now">{AVAILABLE_TYPES.map((t) => <option key={t} value={t}>{titleCaseRole(t)}</option>)}</optgroup>
            <optgroup label="Roadmap — configuration only">{TYPES.filter((t) => !AVAILABLE_TYPES.includes(t)).map((t) => <option key={t} value={t}>{t}</option>)}</optgroup>
          </Select></Field>
          <Field label="Name" required error={errors.name}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ERP product feed" autoFocus /></Field>
        </div>
        <div>
          <p className="label">Configuration</p>
          <div className="space-y-2">
            {rows.map((r, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Input value={r.key} onChange={(e) => setRow(idx, { key: e.target.value })} placeholder="Key" className="font-mono text-[12.5px]" aria-label="Configuration key" />
                <Input type={r.secret ? 'password' : 'text'} value={r.value} onChange={(e) => setRow(idx, { value: e.target.value })} placeholder="Value" className="font-mono text-[12.5px]" autoComplete="off" aria-label="Configuration value" />
                <label className="flex shrink-0 items-center gap-1.5 text-[12px] text-slate-400" title="Mark as a secret so it is masked in the UI and stored masked"><KeyRound className="h-3.5 w-3.5" /><input type="checkbox" checked={r.secret} onChange={(e) => setRow(idx, { secret: e.target.checked })} />Secret</label>
                <Button size="sm" variant="ghost" onClick={() => setRows(rows.filter((_, i) => i !== idx))} disabled={rows.length === 1} aria-label="Remove entry">Remove</Button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <Button size="sm" variant="secondary" onClick={() => setRows([...rows, { key: '', value: '', secret: false }])}><Plus className="h-3.5 w-3.5" />Add entry</Button>
            {errors.config && <p className="text-[11.5px] font-medium text-rose-400" role="alert">{errors.config}</p>}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ImportModal({ integration, onClose }: { integration: Integration; onClose: () => void }) {
  const [form, setForm] = useState({ entityType: 'CUSTOMERS', url: '', recordPath: '', apiKey: '' });
  const [fields, setFields] = useState(FIELD_PRESETS.CUSTOMERS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SyncRecord | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const run = useAction((b: { entityType: string; url: string; recordPath?: string; fieldMap: Record<string, string>; apiKey?: string }) => api.post<SyncRecord>(`/integrations/${integration.id}/import`, b), {
    success: 'Import finished.', invalidate: ['integrations'],
    onError: () => setErrors({}),
  });

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!/^https:\/\/.+/i.test(form.url.trim())) errs.url = 'Enter an HTTPS URL that returns JSON.';
    const fieldMap: Record<string, string> = {};
    fields.forEach(([k, v]) => { if (k.trim() && v.trim()) fieldMap[k.trim()] = v.trim(); });
    if (!Object.keys(fieldMap).length) errs.fields = 'Map at least one field.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const r = await run.run({ entityType: form.entityType, url: form.url.trim(), recordPath: form.recordPath.trim() || undefined, fieldMap, apiKey: form.apiKey.trim() || undefined });
    if (r) setResult(r);
  };

  return (
    <Modal open onClose={onClose} title="Run REST import" description={integration.name} size="lg"
      footer={result ? <Button onClick={onClose}>Done</Button> : <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={run.loading} onClick={() => void submit()}><ArrowDownToLine className="h-4 w-4" />Run import</Button></>}>
      {result ? (
        <div className="space-y-3">
          <div className={`alert-${result.status === 'SUCCESS' ? 'success' : 'danger'}`}>
            <p className="font-semibold">{result.status === 'SUCCESS' ? 'Import completed' : 'Import failed'} — {result.itemsProcessed} record{result.itemsProcessed === 1 ? '' : 's'} processed ({result.entityType.toLowerCase()}).</p>
            {result.errorMessage && <p className="mt-1 break-words text-[12px]">{result.errorMessage}</p>}
          </div>
          <p className="text-[12.5px] text-slate-500">Customers are matched by code (or name) and products by code, so re-running the import updates existing records instead of creating duplicates. The API key you entered was used for this request only and was not stored.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Import"><Select value={form.entityType} onChange={(e) => { setForm({ ...form, entityType: e.target.value }); setFields(FIELD_PRESETS[e.target.value] ?? []); }}><option value="CUSTOMERS">Customers</option><option value="PRODUCTS">Products</option></Select></Field>
            <Field label="Record path" hint="Dot path inside the response that holds the array, e.g. result.items. Leave blank if the response is the array."><Input value={form.recordPath} onChange={set('recordPath')} className="font-mono text-[12.5px]" placeholder="result.items" /></Field>
          </div>
          <Field label="Endpoint URL" required error={errors.url}><Input value={form.url} onChange={set('url')} className="font-mono text-[12.5px]" placeholder="https://erp.example.com/api/customers" autoComplete="off" /></Field>
          <Field label="Bearer API key" hint="Optional. Sent as an Authorization header for this run only — never stored."><Input type="password" value={form.apiKey} onChange={set('apiKey')} autoComplete="off" /></Field>
          <div>
            <div className="flex items-center justify-between"><p className="label">Field map — RevCheck field ← JSON path</p><span className="text-[11.5px] text-slate-500">Presets use Odoo-style field names; adjust them to your system.</span></div>
            <div className="space-y-2">
              {fields.map(([k, v], idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input value={k} onChange={(e) => setFields(fields.map((f, i) => (i === idx ? [e.target.value, f[1]] : f)))} className="w-44 font-mono text-[12.5px]" aria-label="RevCheck field" />
                  <span className="text-slate-600">←</span>
                  <Input value={v} onChange={(e) => setFields(fields.map((f, i) => (i === idx ? [f[0], e.target.value] : f)))} className="font-mono text-[12.5px]" aria-label="JSON path" />
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <Button size="sm" variant="secondary" onClick={() => setFields([...fields, ['', '']])}><Plus className="h-3.5 w-3.5" />Add mapping</Button>
              {errors.fields && <p className="text-[11.5px] font-medium text-rose-400" role="alert">{errors.fields}</p>}
            </div>
            <p className="mt-2 text-[11.5px] text-slate-500">Required: customers need <span className="font-mono">name</span>, products need <span className="code">code</span>. Other fields are optional.</p>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── Webhooks ───────────────────────────────────────────────────────────────

function WebhooksTab({ rows, deliveries, loading, error, deliveriesError, refetch, writable }: {
  rows: Webhook[] | undefined; deliveries: Delivery[] | undefined; loading: boolean; error: string | null; deliveriesError: string | null; refetch: () => void; writable: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ id: string; secret: string; note: string } | null>(null);
  const [testing, setTesting] = useState<Webhook | null>(null);
  const [deleting, setDeleting] = useState<Webhook | null>(null);
  const [payload, setPayload] = useState<Delivery | null>(null);

  const toggle = useAction((w: Webhook) => api.post<null>(`/integrations/webhooks/${w.id}/toggle`, { active: !w.isActive }), {
    success: 'Webhook updated', invalidate: ['integrations', 'webhooks'],
  });
  const test = useAction((w: Webhook) => api.post<{ queued: number }>(`/integrations/webhooks/${w.id}/test`, {}), {
    success: (r) => (r.queued > 0 ? `Test event queued — check the deliveries table below for the response.` : 'No delivery was queued for this endpoint.'), invalidate: ['integrations', 'webhooks'],
  });
  const remove = useAction((w: Webhook) => api.del<null>(`/integrations/webhooks/${w.id}`), { success: 'Webhook deleted.', invalidate: ['integrations', 'webhooks'] });

  const columns: Array<Column<Webhook>> = [
    {
      key: 'url', header: 'Endpoint', render: (w) => (
        <div className="min-w-0">
          <p className="max-w-md truncate font-mono text-[12.5px] text-slate-100" title={w.url}>{w.url}</p>
          <p className="text-[12px] text-slate-500">Signing secret <span className="font-mono text-slate-400">{w.secretPreview}</span> · added {fmtAgo(w.createdAt)}</p>
        </div>
      ),
    },
    { key: 'events', header: 'Events', render: (w) => <div className="flex max-w-xs flex-wrap gap-1">{eventsOf(w).map((e) => <Badge key={e} className="bg-white/[0.04] text-slate-300 ring-white/10">{e}</Badge>)}</div> },
    { key: 'isActive', header: 'Active', render: (w) => (
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <Toggle checked={w.isActive} onChange={() => void toggle.run(w)} disabled={!writable || toggle.loading} label={`${w.url} active`} />
        <span className={`text-[12px] ${w.isActive ? 'text-slate-400' : 'text-slate-600'}`}>{w.isActive ? 'On' : 'Off'}</span>
      </div>
    ) },
    ...(writable ? [{
      key: 'actions', header: '', align: 'right' as const, render: (w: Webhook) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => void test.run(w)} loading={test.loading} title="Send a ping event and record the response"><Send className="h-3.5 w-3.5" />Test</Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(w)} aria-label={`Delete webhook ${w.url}`}><Trash2 className="h-3.5 w-3.5" />Delete</Button>
        </div>
      ),
    }] : []),
  ];

  const urlById = useMemo(() => new Map((rows ?? []).map((w) => [w.id, w.url])), [rows]);
  const deliveryColumns: Array<Column<Delivery>> = [
    { key: 'createdAt', header: 'Delivered', render: (d) => <span title={fmtDateTime(d.createdAt)}>{fmtDateTime(d.createdAt)}</span> },
    { key: 'endpointId', header: 'Endpoint', render: (d) => <span className="max-w-xs truncate font-mono text-[12px] text-slate-300" title={urlById.get(d.endpointId)}>{urlById.get(d.endpointId) ?? 'Deleted endpoint'}</span> },
    { key: 'event', header: 'Event', render: (d) => <Badge className="bg-white/[0.04] text-slate-300 ring-white/10">{d.event}</Badge> },
    { key: 'status', header: 'Status', render: (d) => <StatusBadge status={d.status} label={humanize(d.status)} /> },
    { key: 'attempts', header: 'Attempts', align: 'right', render: (d) => <span className="tabular">{d.attempts}</span> },
    { key: 'responseCode', header: 'HTTP', render: (d) => (d.responseCode != null ? <span className={`tabular font-mono ${d.responseCode < 300 ? 'text-emerald-300' : 'text-rose-300'}`}>{d.responseCode}</span> : <span className="text-slate-600">—</span>) },
    { key: 'deliveredAt', header: 'Completed', render: (d) => (d.deliveredAt ? fmtAgo(d.deliveredAt) : d.nextRetryAt ? <span className="text-amber-300">retry {fmtAgo(d.nextRetryAt)}</span> : <span className="text-slate-600">—</span>) },
    { key: 'payload', header: '', render: (d) => <Button size="sm" variant="ghost" onClick={() => setPayload(d)} aria-label="View payload"><Eye className="h-3.5 w-3.5" />Payload</Button> },
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-slate-400">Choose events explicitly to send order and change IDs. Test pings go to the selected endpoint only. Delivery runs in the background. Ask your administrator to approve the HTTPS host first.</p>
        {writable && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Add webhook</Button>}
      </div>
      {error ? <ErrorState message={error} onRetry={refetch} /> : !rows ? <LoadingBlock label="Loading webhooks…" /> : (
        <DataTable columns={columns} rows={rows} loading={loading && !rows} dense emptyTitle="No webhook endpoints yet." emptyDescription="Register an HTTPS URL to receive signed RevCheck events."
          emptyAction={writable ? <Button size="sm" onClick={() => setCreating(true)}><Plus className="h-3.5 w-3.5" />Add webhook</Button> : undefined} />
      )}

      <h2 className="mb-3 mt-6 text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Recent deliveries</h2>
      <p className="mb-3 text-[12px] text-slate-500">Latest 50 delivery attempts across your endpoints.</p>
      {deliveriesError ? <ErrorState message={deliveriesError} onRetry={refetch} /> : !deliveries ? <LoadingBlock label="Loading deliveries…" /> : (
        <DataTable columns={deliveryColumns} rows={deliveries} dense emptyTitle="No deliveries yet." emptyDescription="Use Test on an endpoint to send a ping and see the response here." />
      )}

      {creating && <WebhookModal onClose={() => setCreating(false)} onCreated={(r) => { setCreating(false); setCreated(r); }} />}
      <Modal open={Boolean(created)} onClose={() => setCreated(null)} title="Store your signing secret" description={created?.note}
        footer={<Button onClick={() => setCreated(null)}>I have saved it</Button>}>
        {created && (
          <div className="space-y-3">
            <p className="text-[13px] leading-relaxed text-slate-400">Use this secret to verify that requests to <span className="font-mono text-slate-200">{rows?.find((w) => w.id === created.id)?.url ?? 'your endpoint'}</span> come from RevCheck. It is shown once only.</p>
            <div className="flex items-center gap-2 border border-white/[0.08] bg-white/[0.02] px-3 py-2">
              <code className="min-w-0 flex-1 break-all font-mono text-[12.5px] text-slate-100">{created.secret}</code>
              <CopyButton text={created.secret} />
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={Boolean(deleting)} title="Delete webhook" confirmLabel="Delete" loading={remove.loading}
        message={deleting ? `Delete ${deleting.url}? RevCheck will stop sending events to this address immediately. Associated delivery history will be removed.` : ''}
        onConfirm={async () => { if (await remove.run(deleting!) !== undefined) setDeleting(null); }}
        onCancel={() => setDeleting(null)}
      />
      <Drawer open={Boolean(payload)} onClose={() => setPayload(null)} title="Delivery payload" subtitle={payload ? `${payload.event} · ${fmtDateTime(payload.createdAt)}` : undefined} wide>
        {payload && (
          <div className="space-y-4">
            <div className={`alert-${payload.status === 'DELIVERED' ? 'success' : payload.status === 'FAILED' ? 'danger' : 'warning'}`}>
              <p className="font-semibold">{humanize(payload.status)} · {payload.attempts} attempt{payload.attempts === 1 ? '' : 's'}{payload.responseCode != null ? ` · HTTP ${payload.responseCode}` : ''}</p>
              {payload.errorMessage && <p className="mt-1 break-words text-[12px]">{payload.errorMessage}</p>}
            </div>
            <div className="flex items-center justify-between"><p className="section-label">Payload</p><CopyButton text={JSON.stringify(payload.payload, null, 2)} /></div>
            <pre className="max-h-[50vh] overflow-auto border border-white/[0.08] bg-white/[0.02] p-3 font-mono text-[12px] leading-relaxed text-slate-300">{JSON.stringify(payload.payload, null, 2)}</pre>
          </div>
        )}
      </Drawer>
    </>
  );
}

function WebhookModal({ onClose, onCreated }: { onClose: () => void; onCreated: (r: { id: string; secret: string; note: string }) => void }) {
  const [form, setForm] = useState({ url: '', events: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useAction((b: { url: string; events: string[] }) => api.post<{ id: string; secret: string; note: string }>('/integrations/webhooks', b), {
    success: 'Webhook endpoint created.', invalidate: ['integrations', 'webhooks'],
  });

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!/^https:\/\/.+/i.test(form.url.trim())) errs.url = 'Enter an HTTPS URL.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const events = form.events.split(',').map((e) => e.trim().toUpperCase()).filter(Boolean);
    const r = await create.run({ url: form.url.trim(), events });
    if (r) onCreated(r);
  };

  return (
    <Modal open onClose={onClose} title="Add webhook" description="RevCheck sends a POST request with a JSON body for each matching event and retries failures."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={create.loading} onClick={() => void submit()}>Create webhook</Button></>}>
      <div className="space-y-4">
        <Field label="Endpoint URL" required error={errors.url}><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} className="font-mono text-[12.5px]" placeholder="https://example.com/hooks/revcheck" autoComplete="off" autoFocus /></Field>
        <Field label="Events" hint="Explicitly subscribe to send order and change IDs.">
          <select className="w-full bg-transparent p-2" value={form.events} onChange={e=>setForm({...form,events:e.target.value})}>
            <option value="">Test pings only</option>
            <option value="CHANGE_APPROVED">Customer approval recorded</option>
            <option value="CHARGE_MISSING">Approved charge missing</option>
            <option value="CHANGE_APPROVED,CHARGE_MISSING">Both events</option>
          </select>
        </Field>
        <div className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-slate-400"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" /><span>A signing secret is generated when you create the endpoint and shown once. Copy it before closing this dialog — afterwards only a short preview is displayed.</span></div>
      </div>
    </Modal>
  );
}

// ─── Sync records ───────────────────────────────────────────────────────────

function SyncsTab({ rows, integrations, loading, error, refetch }: { rows: SyncRecord[] | undefined; integrations?: Integration[]; loading: boolean; error: string | null; refetch: () => void }) {
  const nameById = useMemo(() => new Map((integrations ?? []).map((i) => [i.id, i.name])), [integrations]);
  const columns: Array<Column<SyncRecord>> = [
    { key: 'createdAt', header: 'Started', render: (r) => <span title={fmtDateTime(r.createdAt)}>{fmtDateTime(r.createdAt)}</span> },
    { key: 'integrationId', header: 'Integration', render: (r) => <span className="flex items-center gap-2 text-slate-200"><RefreshCw className="h-3.5 w-3.5 text-slate-500" />{nameById.get(r.integrationId) ?? 'Deleted integration'}</span> },
    { key: 'entityType', header: 'Imported', render: (r) => <span className="capitalize text-slate-300">{r.entityType.toLowerCase()}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'itemsProcessed', header: 'Records', align: 'right', render: (r) => <span className="tabular">{r.itemsProcessed}</span> },
    { key: 'errorMessage', header: 'Message', render: (r) => (r.errorMessage ? <span className="block max-w-md truncate text-[12px] text-rose-300" title={r.errorMessage}>{r.errorMessage}</span> : <span className="text-slate-600">—</span>) },
  ];
  return (
    <>
      <p className="mb-4 max-w-2xl text-[12.5px] text-slate-500">Every REST import run is recorded here with its outcome, for the audit trail.</p>
      {error ? <ErrorState message={error} onRetry={refetch} /> : !rows ? <LoadingBlock label="Loading sync records…" /> : (
        <DataTable columns={columns} rows={rows} loading={loading && !rows} dense emptyTitle="No sync records yet." emptyDescription="Run an import from the Integrations tab to see its result here." />
      )}
    </>
  );
}
