import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, Plus } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth, can } from '../../stores/auth';
import { Button, ConfirmDialog, Field, Input, Modal, PageHeader, Select, StatusBadge, Textarea } from '../../components/ui';
import { DataTable, FilterBar, SearchInput, type Column } from '../../components/DataTable';
import { fmtNum } from '../../lib/format';
import type { Customer } from './CustomerDetail';

// ─── Request shape (CustomerController.CustomerRequest) ───────────────────
const ADDRESS_KEYS = ['line1', 'line2', 'city', 'state', 'postalCode', 'country'] as const;
type AddressKey = (typeof ADDRESS_KEYS)[number];
export type Address = Partial<Record<AddressKey, string>>;
export interface CustomerRequest {
  name: string; code?: string; legalName?: string; email?: string; phone?: string; website?: string; taxId?: string;
  billingAddress?: Address; shippingAddress?: Address; currency?: string; paymentTermsDays?: number; status?: string; notes?: string;
}
interface AddressForm { line1: string; line2: string; city: string; state: string; postalCode: string; country: string }
interface Form {
  name: string; code: string; legalName: string; email: string; phone: string; website: string; taxId: string;
  currency: string; paymentTermsDays: string; status: string; notes: string; billingAddress: AddressForm; shippingAddress: AddressForm;
}
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'CAD', 'AUD'];
const emptyAddress = (): AddressForm => ({ line1: '', line2: '', city: '', state: '', postalCode: '', country: '' });
const text = (v: string) => (v.trim() ? v.trim() : undefined);

function toForm(c: Partial<Customer> | null | undefined, defaultCurrency: string): Form {
  const addr = (x?: Address | null): AddressForm => ({ ...emptyAddress(), ...(x ?? {}) });
  return {
    name: c?.name ?? '', code: c?.code ?? '', legalName: c?.legalName ?? '', email: c?.email ?? '', phone: c?.phone ?? '',
    website: c?.website ?? '', taxId: c?.taxId ?? '', currency: c?.currency ?? defaultCurrency,
    paymentTermsDays: c?.paymentTermsDays != null ? String(c.paymentTermsDays) : '30', status: c?.status ?? 'ACTIVE', notes: c?.notes ?? '',
    billingAddress: addr(c?.billingAddress), shippingAddress: addr(c?.shippingAddress),
  };
}

function validate(f: Form): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.name.trim()) e.name = 'Customer name is required.';
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address.';
  if (f.website.trim() && !/^https?:\/\/\S+$/i.test(f.website.trim())) e.website = 'Start the address with http:// or https://';
  const days = Number(f.paymentTermsDays);
  if (f.paymentTermsDays.trim() === '' || !Number.isInteger(days) || days < 0 || days > 730) e.paymentTermsDays = 'Enter a whole number of days (0–730).';
  return e;
}

function toRequest(f: Form): CustomerRequest {
  const addr = (a: AddressForm): Address | undefined => {
    const out: Address = {};
    let any = false;
    for (const k of ADDRESS_KEYS) { const v = a[k].trim(); if (v) { out[k] = v; any = true; } }
    return any ? out : undefined;
  };
  return {
    name: f.name.trim(), code: text(f.code), legalName: text(f.legalName), email: text(f.email), phone: text(f.phone), website: text(f.website),
    taxId: text(f.taxId), billingAddress: addr(f.billingAddress), shippingAddress: addr(f.shippingAddress), currency: f.currency || undefined,
    paymentTermsDays: Number(f.paymentTermsDays), status: f.status || undefined, notes: text(f.notes),
  };
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="section-label mb-2.5">{title}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  );
}

/** Create/edit form shared by the customers list (modal) and the customer detail page (drawer). */
export function CustomerForm({ formId, initial, defaultCurrency, onSubmit, submitting, submitLabel, onCancel }: {
  formId: string; initial?: Partial<Customer> | null; defaultCurrency: string;
  onSubmit: (body: CustomerRequest) => void; submitting: boolean; submitLabel: string; onCancel?: () => void;
}) {
  const [f, setF] = useState<Form>(() => toForm(initial, defaultCurrency));
  const [errors, setErrors] = useState<Record<string, string>>({});
  type TextKey = Exclude<keyof Form, 'billingAddress' | 'shippingAddress'>;
  const set = (k: TextKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const setAddress = (which: 'billingAddress' | 'shippingAddress', k: AddressKey, v: string) => setF((p) => ({ ...p, [which]: { ...p[which], [k]: v } }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(f);
    setErrors(errs);
    if (!Object.keys(errs).length) onSubmit(toRequest(f));
  };
  const addressFields = (which: 'billingAddress' | 'shippingAddress') => (
    <div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-3">
      {ADDRESS_KEYS.map((k) => (
        <Field key={k} label={{ line1: 'Line 1', line2: 'Line 2', city: 'City', state: 'State / province', postalCode: 'Postal code', country: 'Country' }[k]}>
          <Input value={f[which][k]} onChange={(e) => setAddress(which, k, e.target.value)} />
        </Field>
      ))}
    </div>
  );
  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-5">
      <FormSection title="Identity">
        <Field label="Customer name" required error={errors.name}><Input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Code" hint="Leave blank to auto-generate"><Input value={f.code} onChange={set('code')} className="font-mono uppercase" placeholder="CUST-…" /></Field>
        <Field label="Legal name"><Input value={f.legalName} onChange={set('legalName')} /></Field>
        <Field label="Email" error={errors.email}><Input type="email" value={f.email} onChange={set('email')} placeholder="purchase@company.com" /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} placeholder="+91 …" /></Field>
        <Field label="Tax ID / GSTIN"><Input value={f.taxId} onChange={set('taxId')} /></Field>
        <div className="sm:col-span-2 lg:col-span-3"><Field label="Website" error={errors.website}><Input value={f.website} onChange={set('website')} placeholder="https://" /></Field></div>
      </FormSection>
      <FormSection title="Commercial">
        <Field label="Currency"><Select value={f.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
        <Field label="Payment terms" error={errors.paymentTermsDays} hint="Days from invoice date until payment is due">
          <div className="relative"><Input type="number" min={0} max={730} step={1} value={f.paymentTermsDays} onChange={set('paymentTermsDays')} className="pr-12" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">days</span></div>
        </Field>
        <Field label="Status"><Select value={f.status} onChange={set('status')}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></Select></Field>
      </FormSection>
      <div>
        <p className="section-label mb-2.5">Billing address</p>
        {addressFields('billingAddress')}
      </div>
      <div>
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <p className="section-label">Shipping address</p>
          <Button type="button" size="sm" variant="ghost" onClick={() => setF((p) => ({ ...p, shippingAddress: { ...p.billingAddress } }))}><Copy className="h-3.5 w-3.5" />Same as billing</Button>
        </div>
        {addressFields('shippingAddress')}
      </div>
      <Field label="Notes"><Textarea value={f.notes} onChange={set('notes')} placeholder="Internal notes about this customer" /></Field>
      {onCancel && (
        <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button type="submit" loading={submitting}>{submitLabel}</Button>
        </div>
      )}
    </form>
  );
}

/** Stops row-level buttons from also triggering the row click / row keyboard navigation. */
function RowActions({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{children}</span>;
}

export default function CustomersList() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const writable = can(user?.permissions, 'customers:write');
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsNew = searchParams.get('new') === '1';
  const list = useList<Customer>('/customers');
  const [editor, setEditor] = useState<{ open: boolean; customer?: Customer }>(() => ({ open: wantsNew }));
  const [doomed, setDoomed] = useState<Customer | null>(null);

  // "/customers?new=1" (top-bar New menu) opens the create modal, even when the page is already mounted.
  useEffect(() => { if (wantsNew) setEditor({ open: true }); }, [wantsNew]);
  const closeEditor = () => { setEditor({ open: false }); if (wantsNew) setSearchParams({}, { replace: true }); };

  const create = useAction((body: CustomerRequest) => api.post<Customer>('/customers', body), { success: 'Customer created', invalidate: ['customers'] });
  const remove = useAction((id: string) => api.del(`/customers/${id}`), { success: 'Customer deleted', invalidate: ['customers'] });

  const columns: Array<Column<Customer>> = [
    { key: 'code', header: 'Code', sortable: true, render: (c) => <span className="font-mono text-[12.5px] text-slate-200">{c.code}</span> },
    { key: 'name', header: 'Name', sortable: true, className: 'min-w-[200px] max-w-[320px]', render: (c) => (
      <div className="min-w-0"><p className="truncate font-medium text-slate-100">{c.name}</p>{c.legalName && <p className="truncate text-[11.5px] text-slate-500">{c.legalName}</p>}</div>
    ) },
    { key: 'email', header: 'Email / phone', sortable: true, className: 'min-w-[200px] max-w-[280px]', render: (c) => (
      <div className="min-w-0"><p className="truncate text-slate-300">{c.email ?? '—'}</p><p className="truncate text-[11.5px] text-slate-500">{c.phone ?? ''}</p></div>
    ) },
    { key: 'currency', header: 'Currency', sortable: true, render: (c) => c.currency },
    { key: 'paymentTermsDays', header: 'Payment terms', sortable: true, align: 'right', render: (c) => <span className="tabular">{fmtNum(c.paymentTermsDays)} days</span> },
    { key: 'status', header: 'Status', sortable: true, render: (c) => <StatusBadge status={c.status} /> },
    ...(writable ? [{
      key: 'actions', header: '', className: 'text-right',
      render: (c: Customer) => <RowActions><Button size="sm" variant="ghost" onClick={() => setDoomed(c)}>Delete</Button></RowActions>,
    }] : []),
  ];

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Companies you quote and supply. Open a customer for order intelligence, contacts and pricing agreements."
        actions={writable && <Button onClick={() => setEditor({ open: true })}><Plus className="h-4 w-4" />New customer</Button>}
      />
      <FilterBar>
        <SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search by name or code…" className="w-full sm:w-80" />
      </FilterBar>
      <DataTable<Customer>
        columns={columns}
        rows={list.rows}
        meta={list.meta}
        loading={list.loading}
        error={list.error}
        sort={list.sort}
        onSort={(by, dir) => { list.setPage(1); list.onSort(by, dir); }}
        onPage={list.setPage}
        onRowClick={(c) => navigate(`/customers/${c.id}`)}
        emptyTitle="No customers found"
        emptyDescription={list.q ? `No customer matches “${list.q}”.` : 'Create your first customer to start quoting and receiving orders.'}
        emptyAction={!list.q && writable ? <Button onClick={() => setEditor({ open: true })}><Plus className="h-4 w-4" />New customer</Button> : undefined}
      />

      <Modal
        open={editor.open}
        onClose={closeEditor}
        title="New customer"
        description="The customer code is generated automatically when left blank."
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={closeEditor}>Cancel</Button>
            <Button type="submit" form="customer-form" loading={create.loading}>Create customer</Button>
          </>
        )}
      >
        <CustomerForm formId="customer-form" defaultCurrency={user?.organization?.currency ?? 'INR'} submitting={create.loading} submitLabel="Create customer"
          onSubmit={async (body) => { const created = await create.run(body); if (created) { closeEditor(); navigate(`/customers/${created.id}`); } }} />
      </Modal>

      <ConfirmDialog
        open={Boolean(doomed)}
        title="Delete customer"
        message={doomed ? `Delete ${doomed.name} (${doomed.code})? Contacts and pricing agreements are removed with it. Customers that already have orders cannot be deleted — set them to inactive instead.` : ''}
        confirmLabel="Delete customer"
        loading={remove.loading}
        onCancel={() => setDoomed(null)}
        onConfirm={async () => { if (doomed && await remove.run(doomed.id) !== undefined) setDoomed(null); }}
      />
    </div>
  );
}
