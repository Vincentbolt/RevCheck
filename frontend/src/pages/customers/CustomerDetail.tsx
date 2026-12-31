import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth, can } from '../../stores/auth';
import {
  Badge, Button, ConfirmDialog, Crumb, Drawer, ErrorState, Field, Input, KeyValue, LoadingBlock, Modal, PageHeader, SectionCard,
  Select, StatCard, StatusBadge, SeverityBadge, Tab, Tabs, Textarea, Toggle,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { BarList, CATEGORY_COLOR } from '../../components/ChartKit';
import { fmtDate, fmtMoney, fmtNum, fmtPct, humanize } from '../../lib/format';
import { CustomerForm, type Address, type CustomerRequest } from './CustomersList';
import type { Product } from '../products/ProductsList';

// ─── Response shapes (verified against GET /customers/*) ──────────────────
const ADDRESS_KEYS = ['line1', 'line2', 'city', 'state', 'postalCode', 'country'] as const;
export interface Customer {
  id: string; createdAt: string; code: string; name: string; legalName?: string; email?: string; phone?: string; website?: string; taxId?: string;
  billingAddress?: Address | null; shippingAddress?: Address | null; currency: string; paymentTermsDays: number; status: string; notes?: string;
}
export interface CustomerContact { id: string; customerId: string; name: string; email?: string; phone?: string; designation?: string; primary?: boolean }
export interface PricingAgreement {
  id: string; customerId: string; productId?: string | null; agreementNumber?: string; price: number; currency: string; minQty: number; maxQty?: number | null;
  discountPct: number; paymentTermsDays?: number | null; validFrom?: string; validTo?: string; notes?: string;
}
export interface CustomerIntelligence {
  totalOrders: number; totalOrderValue: number; currency: string; avgMarginPct: number; ordersWithDiscrepancies: number; discrepancyRatePct: number;
  revisionCount: number; revisionRatePct: number; changeRequests: number; additionalWorkRequested: number; approvedAdditionalCharges: number;
  pendingCommercialDecisions: number; financialExposure: number;
  marginLossReasons: Array<{ category: string; findings: number; impact: number }>;
  recentFindings: Array<{ number: string; title: string; severity: string; status: string; financial_impact: number; created_at: string }>;
  evidenceNote: string;
}
interface PurchaseOrder { id: string; number: string; status: string; revisionLabel?: string; orderDate?: string; deliveryDate?: string; total: number; currency: string; verificationStatus?: string }

// ─── Request shapes (CustomerController.ContactRequest / AgreementRequest) ─
interface ContactRequest { name: string; email?: string; phone?: string; designation?: string; isPrimary?: boolean }
interface AgreementRequest {
  productId?: string; agreementNumber?: string; price: number; currency?: string; minQty?: number; maxQty?: number; discountPct?: number;
  paymentTermsDays?: number; validFrom?: string; validTo?: string; notes?: string;
}
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'CAD', 'AUD'];
const text = (v: string) => (v.trim() ? v.trim() : undefined);
const addressText = (a?: Address | null) => (a ? ADDRESS_KEYS.map((k) => a[k]).filter(Boolean).join(', ') : '—');

/** Stops row-level buttons from also triggering the row click / row keyboard navigation. */
function RowActions({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{children}</span>;
}

function ContactForm({ formId, onSubmit, submitting }: { formId: string; onSubmit: (r: ContactRequest) => void; submitting: boolean }) {
  const [f, setF] = useState({ name: '', designation: '', email: '', phone: '', isPrimary: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: 'name' | 'designation' | 'email' | 'phone') => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = 'Contact name is required.';
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) errs.email = 'Enter a valid email address.';
    setErrors(errs);
    if (!Object.keys(errs).length) onSubmit({ name: f.name.trim(), designation: text(f.designation), email: text(f.email), phone: text(f.phone), isPrimary: f.isPrimary });
  };
  return (
    <form id={formId} onSubmit={submit} noValidate className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Name" required error={errors.name}><Input value={f.name} onChange={set('name')} autoFocus /></Field>
      <Field label="Designation"><Input value={f.designation} onChange={set('designation')} placeholder="Purchase manager" /></Field>
      <Field label="Email" error={errors.email}><Input type="email" value={f.email} onChange={set('email')} /></Field>
      <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Toggle checked={f.isPrimary} onChange={(v) => setF((p) => ({ ...p, isPrimary: v }))} label="Primary contact" />
        <div>
          <p className="text-[13px] font-semibold text-slate-100">Primary contact</p>
          <p className="text-[11.5px] text-slate-500">Quotations and order correspondence go to this person first.</p>
        </div>
      </div>
    </form>
  );
}

function AgreementForm({ formId, products, currency, onSubmit, submitting }: {
  formId: string; products: Product[]; currency: string; onSubmit: (r: AgreementRequest) => void; submitting: boolean;
}) {
  const [f, setF] = useState({ productId: '', agreementNumber: '', price: '', currency, minQty: '1', maxQty: '', discountPct: '0', paymentTermsDays: '', validFrom: '', validTo: '', notes: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const price = Number(f.price);
    if (f.price.trim() === '' || !Number.isFinite(price) || price < 0) errs.price = 'Enter an agreed price (0 or more).';
    const minQty = Number(f.minQty);
    const maxQty = f.maxQty.trim() === '' ? null : Number(f.maxQty);
    if (f.minQty.trim() === '' || !Number.isFinite(minQty) || minQty < 0) errs.minQty = 'Enter the minimum quantity this price applies from.';
    if (maxQty !== null && (!Number.isFinite(maxQty) || maxQty < minQty)) errs.maxQty = 'Must be on or above the minimum quantity.';
    if (f.validFrom && f.validTo && f.validTo < f.validFrom) errs.validTo = 'Must be on or after the start date.';
    const discountPct = Number(f.discountPct);
    if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100) errs.discountPct = 'Enter a percentage between 0 and 100.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit({
      productId: f.productId || undefined, agreementNumber: text(f.agreementNumber), price, currency: f.currency, minQty, maxQty: maxQty ?? undefined,
      discountPct, paymentTermsDays: f.paymentTermsDays.trim() === '' ? undefined : Number(f.paymentTermsDays), validFrom: f.validFrom || undefined,
      validTo: f.validTo || undefined, notes: text(f.notes),
    });
  };
  return (
    <form id={formId} onSubmit={submit} noValidate className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className="sm:col-span-2 lg:col-span-3">
        <Field label="Product" hint="Leave blank for an agreement that is not tied to one product">
          <Select value={f.productId} onChange={set('productId')}>
            <option value="">All products / not product-specific</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Agreement number"><Input value={f.agreementNumber} onChange={set('agreementNumber')} placeholder="PA-2027-01" /></Field>
      <Field label="Agreed price" required error={errors.price}><Input type="number" min={0} step="any" value={f.price} onChange={set('price')} className="tabular" /></Field>
      <Field label="Currency"><Select value={f.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
      <Field label="Minimum quantity" required error={errors.minQty}><Input type="number" min={0} step="any" value={f.minQty} onChange={set('minQty')} className="tabular" /></Field>
      <Field label="Maximum quantity" error={errors.maxQty} hint="Leave open for an upper quantity break"><Input type="number" min={0} step="any" value={f.maxQty} onChange={set('maxQty')} className="tabular" /></Field>
      <Field label="Discount" error={errors.discountPct}>
        <div className="relative"><Input type="number" min={0} max={100} step="any" value={f.discountPct} onChange={set('discountPct')} className="tabular pr-8" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">%</span></div>
      </Field>
      <Field label="Payment terms" hint="Days from invoice date">
        <div className="relative"><Input type="number" min={0} step={1} value={f.paymentTermsDays} onChange={set('paymentTermsDays')} className="pr-12" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">days</span></div>
      </Field>
      <Field label="Valid from"><Input type="date" value={f.validFrom} onChange={set('validFrom')} /></Field>
      <Field label="Valid until" error={errors.validTo}><Input type="date" value={f.validTo} onChange={set('validTo')} /></Field>
      <div className="sm:col-span-2 lg:col-span-3"><Field label="Notes"><Textarea value={f.notes} onChange={set('notes')} className="min-h-[64px]" /></Field></div>
    </form>
  );
}

export default function CustomerDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const writable = can(user?.permissions, 'customers:write');
  const orgCurrency = user?.organization?.currency ?? 'INR';
  const [tab, setTab] = useState('intelligence');
  const [editing, setEditing] = useState(false);
  const [contactModal, setContactModal] = useState(false);
  const [doomedContact, setDoomedContact] = useState<CustomerContact | null>(null);
  const [agreementModal, setAgreementModal] = useState(false);
  const [doomedAgreement, setDoomedAgreement] = useState<PricingAgreement | null>(null);

  const customer = useQuery({ queryKey: ['customers', id], queryFn: () => api.get<Customer>(`/customers/${id}`) });
  const intel = useQuery({ queryKey: ['customers', id, 'intelligence'], queryFn: () => api.get<CustomerIntelligence>(`/customers/${id}/intelligence`) });
  const contacts = useQuery({ queryKey: ['customers', id, 'contacts'], queryFn: () => api.get<CustomerContact[]>(`/customers/${id}/contacts`) });
  const agreements = useQuery({ queryKey: ['customers', id, 'agreements'], queryFn: () => api.get<PricingAgreement[]>(`/customers/${id}/agreements`) });
  const products = useQuery({ queryKey: ['products', 'options'], queryFn: () => api.get<Product[]>('/products', { page: 1, pageSize: 200 }), enabled: tab === 'agreements' });
  // The orders endpoint filters by customer only after paginating, so one wide page is requested and the visible count is taken from the rows.
  const orders = useList<PurchaseOrder>('/orders', { customerId: id }, 100);
  const ordersMeta = orders.meta ? { ...orders.meta, total: orders.rows?.length ?? 0 } : undefined;
  const productName = useMemo(() => new Map((products.data?.data ?? []).map((p) => [p.id, `${p.code} · ${p.name}`])), [products.data]);

  const update = useAction((body: CustomerRequest) => api.put<Customer>(`/customers/${id}`, body), { success: 'Customer updated', invalidate: ['customers'] });
  const addContact = useAction((body: ContactRequest) => api.post<CustomerContact>(`/customers/${id}/contacts`, body), { success: 'Contact added', invalidate: ['customers'] });
  const removeContact = useAction((cid: string) => api.del(`/customers/${id}/contacts/${cid}`), { success: 'Contact removed', invalidate: ['customers'] });
  const addAgreement = useAction((body: AgreementRequest) => api.post<PricingAgreement>(`/customers/${id}/agreements`, body), { success: 'Pricing agreement added', invalidate: ['customers'] });
  const removeAgreement = useAction((aid: string) => api.del(`/customers/${id}/agreements/${aid}`), { success: 'Pricing agreement removed', invalidate: ['customers'] });

  if (customer.error) {
    return (
      <div>
        <PageHeader title="Customer" />
        <ErrorState message={customer.error.message} onRetry={() => void customer.refetch()} />
        <Link to="/customers" className="mt-4 inline-block text-[12.5px] font-medium text-brand-300 hover:text-brand-200">Back to customers</Link>
      </div>
    );
  }
  const c = customer.data?.data;
  if (!c) return <div><PageHeader title="Customer" /><LoadingBlock label="Loading customer…" /></div>;
  const i = intel.data?.data;
  const cur = i?.currency ?? c.currency ?? orgCurrency;
  const orderCount = i?.totalOrders ?? orders.rows?.length;

  const contactColumns: Array<Column<CustomerContact>> = [
    { key: 'name', header: 'Name', render: (x) => (<div className="flex items-center gap-2"><span className="font-medium text-slate-100">{x.name}</span>{x.primary && <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">Primary</Badge>}</div>) },
    { key: 'designation', header: 'Designation', render: (x) => x.designation ?? '—' },
    { key: 'email', header: 'Email', className: 'max-w-[260px]', render: (x) => <span className="block truncate">{x.email ?? '—'}</span> },
    { key: 'phone', header: 'Phone', render: (x) => x.phone ?? '—' },
    ...(writable ? [{ key: 'actions', header: '', className: 'text-right', render: (x: CustomerContact) => <RowActions><Button size="sm" variant="ghost" onClick={() => setDoomedContact(x)}>Remove</Button></RowActions> }] : []),
  ];
  const agreementColumns: Array<Column<PricingAgreement>> = [
    { key: 'agreementNumber', header: 'Agreement', render: (a) => <span className="font-mono text-[12.5px] text-slate-200">{a.agreementNumber ?? '—'}</span> },
    { key: 'productId', header: 'Product', className: 'max-w-[280px]', render: (a) => <span className="block truncate">{a.productId ? productName.get(a.productId) ?? 'Product no longer exists' : 'Not product-specific'}</span> },
    { key: 'price', header: 'Price', align: 'right', render: (a) => <span className="tabular font-semibold text-slate-100">{fmtMoney(a.price, a.currency)}</span> },
    { key: 'minQty', header: 'Quantity break', align: 'right', render: (a) => <span className="tabular">{a.maxQty != null ? `${fmtNum(a.minQty, 4)} – ${fmtNum(a.maxQty, 4)}` : `${fmtNum(a.minQty, 4)}+`}</span> },
    { key: 'discountPct', header: 'Discount', align: 'right', render: (a) => <span className="tabular">{fmtPct(a.discountPct)}</span> },
    { key: 'paymentTermsDays', header: 'Terms', align: 'right', render: (a) => (a.paymentTermsDays != null ? <span className="tabular">{fmtNum(a.paymentTermsDays)} days</span> : '—') },
    { key: 'validTo', header: 'Valid', render: (a) => (a.validFrom || a.validTo ? `${fmtDate(a.validFrom)} → ${fmtDate(a.validTo)}` : '—') },
    { key: 'notes', header: 'Notes', className: 'max-w-[260px]', render: (a) => <span className="block truncate text-slate-400">{a.notes ?? '—'}</span> },
    ...(writable ? [{ key: 'actions', header: '', className: 'text-right', render: (a: PricingAgreement) => <RowActions><Button size="sm" variant="ghost" onClick={() => setDoomedAgreement(a)}>Remove</Button></RowActions> }] : []),
  ];
  const orderColumns: Array<Column<PurchaseOrder>> = [
    { key: 'number', header: 'Order', render: (o) => (<div className="flex items-center gap-2"><span className="font-mono text-[12.5px] font-medium text-slate-100">{o.number}</span>{o.revisionLabel && o.revisionLabel !== 'ORIGINAL' && <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">{o.revisionLabel}</Badge>}</div>) },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
    { key: 'orderDate', header: 'Order date', render: (o) => fmtDate(o.orderDate) },
    { key: 'deliveryDate', header: 'Delivery', render: (o) => fmtDate(o.deliveryDate) },
    { key: 'total', header: 'Total', align: 'right', render: (o) => <span className="tabular font-semibold text-slate-100">{fmtMoney(o.total, o.currency)}</span> },
    { key: 'verificationStatus', header: 'Verification', render: (o) => <StatusBadge status={o.verificationStatus} /> },
  ];

  return (
    <div>
      <PageHeader
        title={c.name}
        breadcrumb={<Crumb><Link to="/customers" className="transition hover:text-slate-200">Customers</Link></Crumb>}
        subtitle={`${c.legalName && c.legalName !== c.name ? `${c.legalName} · ` : ''}${c.code}`}
        meta={(
          <>
            <StatusBadge status={c.status} />
            <Badge className="bg-white/[0.04] text-slate-300 ring-white/10">{c.currency}</Badge>
            <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">{fmtNum(c.paymentTermsDays)}-day payment terms</Badge>
          </>
        )}
        actions={(
          <>
            <Link to={`/quotations/new?customerId=${c.id}`}><Button variant="secondary">New quotation</Button></Link>
            {writable && <Button onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />Edit customer</Button>}
          </>
        )}
      />

      <Tabs value={tab} onChange={setTab}>
        <Tab id="intelligence" label="Intelligence" />
        <Tab id="orders" label="Orders" count={orderCount} />
        <Tab id="contacts" label="Contacts" count={contacts.data?.data.length} />
        <Tab id="agreements" label="Pricing agreements" count={agreements.data?.data.length} />
      </Tabs>

      {tab === 'intelligence' && (
        <div className="mt-4">
          {intel.error ? <ErrorState message={intel.error.message} onRetry={() => void intel.refetch()} /> : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <StatCard label="Orders" value={fmtNum(i?.totalOrders)} sub={`${fmtMoney(i?.totalOrderValue, cur)} total order value`} loading={intel.isLoading} />
                <StatCard label="Average margin" value={fmtPct(i?.avgMarginPct)} sub="Current margin across this customer's orders" tone="success" loading={intel.isLoading} />
                <StatCard label="Financial exposure" value={fmtMoney(i?.financialExposure, cur)} sub="Open discrepancies on their orders" tone={i && i.financialExposure > 0 ? 'danger' : 'success'} loading={intel.isLoading} />
                <StatCard label="Discrepancy rate" value={fmtPct(i?.discrepancyRatePct, 1)} sub={i ? `${i.ordersWithDiscrepancies} of ${i.totalOrders} orders with findings` : undefined} tone={i && i.discrepancyRatePct > 0 ? 'warning' : 'default'} loading={intel.isLoading} />
                <StatCard label="Revision rate" value={fmtPct(i?.revisionRatePct, 1)} sub={i ? `${i.revisionCount} revised order${i.revisionCount === 1 ? '' : 's'} received` : undefined} loading={intel.isLoading} />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatCard label="Change requests" value={fmtNum(i?.changeRequests)} sub={i ? `${i.pendingCommercialDecisions} pending commercial decision${i.pendingCommercialDecisions === 1 ? '' : 's'}` : undefined} tone={i && i.pendingCommercialDecisions > 0 ? 'warning' : 'default'} loading={intel.isLoading} />
                <StatCard label="Additional work requested" value={fmtMoney(i?.additionalWorkRequested, cur)} sub="Additional cost asked for on change requests" tone="warning" loading={intel.isLoading} />
                <StatCard label="Approved additional charges" value={fmtMoney(i?.approvedAdditionalCharges, cur)} sub="Additional charges approved so far" tone="success" loading={intel.isLoading} />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                <SectionCard title="Margin loss by category" subtitle="Discrepancy impact, grouped by finding category" flush>
                  {i?.marginLossReasons.length ? (
                    <BarList
                      items={i.marginLossReasons.map((r) => ({ key: r.category, label: humanize(r.category), sub: `${r.findings} finding${r.findings === 1 ? '' : 's'}`, value: r.impact, tone: CATEGORY_COLOR[r.category] }))}
                      format={(v) => fmtMoney(v, cur)}
                    />
                  ) : <p className="py-6 text-center text-[12.5px] text-slate-500">{intel.isLoading ? ' ' : 'No discrepancies recorded for this customer.'}</p>}
                </SectionCard>
                <SectionCard title="Recent findings" subtitle="Latest discrepancies on this customer's orders" flush>
                  <ul className="divide-y divide-white/[0.04]">
                    {(i?.recentFindings ?? []).map((f, idx) => (
                      <li key={`${f.number}-${idx}`} className="flex items-start gap-3 px-4 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-slate-200">{f.title}</p>
                          <p className="font-mono text-[11.5px] text-slate-500">{f.number} · {fmtDate(f.created_at)}</p>
                        </div>
                        <SeverityBadge severity={f.severity} />
                        <span className="tabular w-24 shrink-0 text-right text-[12.5px] font-semibold text-slate-100">{fmtMoney(f.financial_impact, cur)}</span>
                      </li>
                    ))}
                    {i && !i.recentFindings.length && <li className="px-4 py-6 text-center text-[12.5px] text-slate-500">No discrepancies recorded for this customer.</li>}
                  </ul>
                </SectionCard>
                <SectionCard title="Company profile" subtitle="Contact, tax and address details" actions={writable && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit</Button>}>
                  <KeyValue columns={1} items={[
                    { label: 'Legal name', value: c.legalName ?? '—' },
                    { label: 'Email', value: c.email ?? '—' },
                    { label: 'Phone', value: c.phone ?? '—' },
                    { label: 'Website', value: c.website ?? '—' },
                    { label: 'Tax ID', value: c.taxId ?? '—' },
                    { label: 'Billing address', value: addressText(c.billingAddress) },
                    { label: 'Shipping address', value: addressText(c.shippingAddress) },
                    { label: 'Notes', value: c.notes ?? '—' },
                  ]} />
                </SectionCard>
              </div>
              {i?.evidenceNote && <p className="mt-3 text-[12px] text-slate-600">{i.evidenceNote}</p>}
            </>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="mt-4">
          <DataTable<PurchaseOrder>
            columns={orderColumns}
            rows={orders.rows}
            meta={ordersMeta}
            loading={orders.loading}
            error={orders.error}
            onPage={orders.setPage}
            onRowClick={(o) => navigate(`/orders/${o.id}`)}
            emptyTitle="No orders for this customer"
            emptyDescription="Purchase orders received from this customer will appear here once they are created or uploaded."
          />
          {ordersMeta && orders.meta && orders.meta.total > orders.meta.pageSize && (
            <p className="mt-2 text-[12px] text-slate-500">Showing this customer's orders within the {orders.meta.pageSize} most recent purchase orders — use the pager to look further back.</p>
          )}
        </div>
      )}

      {tab === 'contacts' && (
        <SectionCard className="mt-4" title="Contacts" subtitle="People who receive quotations and order correspondence" actions={writable && <Button size="sm" onClick={() => setContactModal(true)}><Plus className="h-3.5 w-3.5" />Add contact</Button>}>
          <DataTable<CustomerContact>
            columns={contactColumns}
            rows={contacts.data?.data}
            loading={contacts.isLoading}
            error={contacts.error?.message ?? null}
            emptyTitle="No contacts yet"
            emptyDescription="Add a purchase or quality contact so quotations reach the right person."
            emptyAction={writable && !contacts.isLoading ? <Button size="sm" onClick={() => setContactModal(true)}><Plus className="h-3.5 w-3.5" />Add contact</Button> : undefined}
          />
        </SectionCard>
      )}

      {tab === 'agreements' && (
        <SectionCard className="mt-4" title="Pricing agreements" subtitle="Agreed prices with quantity breaks, discounts and payment terms" actions={writable && <Button size="sm" onClick={() => setAgreementModal(true)}><Plus className="h-3.5 w-3.5" />Add agreement</Button>}>
          <DataTable<PricingAgreement>
            columns={agreementColumns}
            rows={agreements.data?.data}
            loading={agreements.isLoading}
            error={agreements.error?.message ?? null}
            emptyTitle="No pricing agreements"
            emptyDescription="Record contracted prices so order verification can check the customer against what was agreed."
            emptyAction={writable && !agreements.isLoading ? <Button size="sm" onClick={() => setAgreementModal(true)}><Plus className="h-3.5 w-3.5" />Add agreement</Button> : undefined}
          />
        </SectionCard>
      )}

      <Drawer open={editing} onClose={() => setEditing(false)} title="Edit customer" subtitle={c.name} wide>
        <CustomerForm
          formId="customer-edit-form" initial={c} defaultCurrency={orgCurrency} submitLabel="Save changes" submitting={update.loading}
          onCancel={() => setEditing(false)}
          onSubmit={(body) => { void update.run(body).then((d) => { if (d) setEditing(false); }); }}
        />
      </Drawer>

      <Modal
        open={contactModal}
        onClose={() => setContactModal(false)}
        title="Add contact"
        description={c.name}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setContactModal(false)}>Cancel</Button>
            <Button type="submit" form="contact-form" loading={addContact.loading}>Add contact</Button>
          </>
        )}
      >
        <ContactForm formId="contact-form" submitting={addContact.loading} onSubmit={(body) => { void addContact.run(body).then((d) => { if (d) setContactModal(false); }); }} />
      </Modal>

      <Modal
        open={agreementModal}
        onClose={() => setAgreementModal(false)}
        title="Add pricing agreement"
        description={c.name}
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setAgreementModal(false)}>Cancel</Button>
            <Button type="submit" form="agreement-form" loading={addAgreement.loading}>Add agreement</Button>
          </>
        )}
      >
        <AgreementForm formId="agreement-form" products={products.data?.data ?? []} currency={c.currency} submitting={addAgreement.loading} onSubmit={(body) => { void addAgreement.run(body).then((d) => { if (d) setAgreementModal(false); }); }} />
      </Modal>

      <ConfirmDialog
        open={Boolean(doomedContact)}
        title="Remove contact"
        message={doomedContact ? `Remove ${doomedContact.name} from ${c.name}'s contacts?` : ''}
        confirmLabel="Remove contact"
        loading={removeContact.loading}
        onCancel={() => setDoomedContact(null)}
        onConfirm={async () => { if (doomedContact && await removeContact.run(doomedContact.id) !== undefined) setDoomedContact(null); }}
      />
      <ConfirmDialog
        open={Boolean(doomedAgreement)}
        title="Remove pricing agreement"
        message={doomedAgreement ? `Remove ${doomedAgreement.agreementNumber ?? 'this agreement'} (${fmtMoney(doomedAgreement.price, doomedAgreement.currency)}) from ${c.name}? Order verification will no longer check against it.` : ''}
        confirmLabel="Remove agreement"
        loading={removeAgreement.loading}
        onCancel={() => setDoomedAgreement(null)}
        onConfirm={async () => { if (doomedAgreement && await removeAgreement.run(doomedAgreement.id) !== undefined) setDoomedAgreement(null); }}
      />
    </div>
  );
}
