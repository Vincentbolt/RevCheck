import LineImport from '../../components/LineImport';
import { profileFor } from '../../lib/industries';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { ArrowLeft, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAction } from '../../hooks/useAction';
import { useAuth, can } from '../../stores/auth';
import {
  Badge, Button, Crumb, ErrorState, Field, HelpTip, Input, LiveDot, LoadingBlock, PageHeader, ProgressBar, SectionCard, Select, Textarea, useToast,
} from '../../components/ui';
import { fmtMoney, fmtPct, humanize } from '../../lib/format';
import type { Customer } from '../customers/CustomerDetail';
import { productUnitCost, type Product } from '../products/ProductsList';
import type { QuotationDetail, QuotationLine } from './QuotationDetail';

// ─── Request shapes (QuotationService.VersionInput / LineInput) ───────────
// LineInput carries ONE cost figure per line (`unitCost`); component-level costs live on the product master.
export interface LineInput {
  productId?: string; description?: string; partNumber?: string; customerPartNumber?: string; materialGrade?: string; drawingNumber?: string;
  drawingRevision?: string; tolerances?: string; finish?: string; processNotes?: string; quantity?: number; unit?: string; unitPrice?: number;
  discountPct?: number; unitCost?: number;
}
export interface VersionInput {
  currency?: string; discountPct?: number; taxPct?: number; shippingCharge?: number; toolingCharge?: number; packagingCharge?: number;
  validUntil?: string; paymentTermsDays?: number; deliveryDays?: number; deliveryLocation?: string; incoterms?: string; freightResponsibility?: string;
  packagingInstructions?: string; termsText?: string; revisionNote?: string; targetMarginPct?: number; lines: LineInput[];
}

interface LineDraft {
  key: string; productId?: string; productLabel: string; description: string; partNumber: string; customerPartNumber: string; materialGrade: string;
  drawingNumber: string; drawingRevision: string; tolerances: string; finish: string; processNotes: string;
  quantity: string; unit: string; unitPrice: string; discountPct: string; unitCost: string;
}
interface HeaderDraft {
  customerId: string; currency: string; discountPct: string; taxPct: string; shippingCharge: string; toolingCharge: string; packagingCharge: string;
  validUntil: string; paymentTermsDays: string; deliveryDays: string; deliveryLocation: string; incoterms: string; freightResponsibility: string;
  packagingInstructions: string; termsText: string; revisionNote: string; targetMarginPct: string;
}
type HeaderKey = Exclude<keyof HeaderDraft, 'customerId'>;

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'CAD', 'AUD'];
const UNITS = ['PCS', 'KG', 'M', 'SET', 'HR', 'SQM', 'L'];
const newKey = () => Math.random().toString(36).slice(2, 10);
const r2 = (x: number) => Math.round(x * 100) / 100;
const num = (v: string) => (v.trim() === '' ? 0 : Number(v));
const text = (v: string) => (v.trim() ? v.trim() : undefined);
const optionalInt = (v: string) => (v.trim() === '' ? undefined : Number(v));

const blankLine = (): LineDraft => ({
  key: newKey(), productLabel: '', description: '', partNumber: '', customerPartNumber: '', materialGrade: '', drawingNumber: '', drawingRevision: '',
  tolerances: '', finish: '', processNotes: '', quantity: '1', unit: 'PCS', unitPrice: '', discountPct: '0', unitCost: '',
});

function fromDetail(d: QuotationDetail): { header: HeaderDraft; lines: LineDraft[] } {
  const v = d.current;
  const str = (x: number | null | undefined) => (x == null ? '' : String(x));
  return {
    header: {
      customerId: d.quotation.customerId, currency: v.currency ?? d.quotation.currency, discountPct: str(v.discountPct), taxPct: str(v.taxPct),
      shippingCharge: str(v.shippingCharge), toolingCharge: str(v.toolingCharge), packagingCharge: str(v.packagingCharge), validUntil: v.validUntil ?? '',
      paymentTermsDays: v.paymentTermsDays == null ? '' : String(v.paymentTermsDays), deliveryDays: v.deliveryDays == null ? '' : String(v.deliveryDays),
      deliveryLocation: v.deliveryLocation ?? '', incoterms: v.incoterms ?? '', freightResponsibility: v.freightResponsibility ?? 'SELLER',
      packagingInstructions: v.packagingInstructions ?? '', termsText: v.termsText ?? '', revisionNote: v.revisionNote ?? '',
      targetMarginPct: d.quotation.targetMarginPct == null ? '' : String(d.quotation.targetMarginPct),
    },
    lines: d.lines.map((l: QuotationLine) => ({
      key: newKey(), productId: l.productId ?? undefined, productLabel: l.partNumber ?? '', description: l.description, partNumber: l.partNumber ?? '',
      customerPartNumber: l.customerPartNumber ?? '', materialGrade: l.materialGrade ?? '', drawingNumber: l.drawingNumber ?? '', drawingRevision: l.drawingRevision ?? '',
      tolerances: l.tolerances ?? '', finish: l.finish ?? '', processNotes: l.processNotes ?? '', quantity: String(l.quantity), unit: l.unit, unitPrice: String(l.unitPrice),
      discountPct: String(l.discountPct ?? 0), unitCost: String(l.unitCost ?? 0),
    })),
  };
}

function toVersion(h: HeaderDraft, lines: LineDraft[]): VersionInput {
  return {
    currency: h.currency || undefined, discountPct: num(h.discountPct), taxPct: num(h.taxPct), shippingCharge: num(h.shippingCharge), toolingCharge: num(h.toolingCharge),
    packagingCharge: num(h.packagingCharge), validUntil: h.validUntil || undefined, paymentTermsDays: optionalInt(h.paymentTermsDays), deliveryDays: optionalInt(h.deliveryDays),
    deliveryLocation: text(h.deliveryLocation), incoterms: text(h.incoterms), freightResponsibility: h.freightResponsibility || 'SELLER',
    packagingInstructions: text(h.packagingInstructions), termsText: text(h.termsText), revisionNote: text(h.revisionNote), targetMarginPct: optionalInt(h.targetMarginPct),
    lines: lines.map((l) => ({
      productId: l.productId, description: text(l.description), partNumber: text(l.partNumber), customerPartNumber: text(l.customerPartNumber), materialGrade: text(l.materialGrade),
      drawingNumber: text(l.drawingNumber), drawingRevision: text(l.drawingRevision), tolerances: text(l.tolerances), finish: text(l.finish), processNotes: text(l.processNotes),
      quantity: num(l.quantity), unit: l.unit || 'PCS', unitPrice: num(l.unitPrice), discountPct: num(l.discountPct), unitCost: l.unitCost.trim() === '' ? undefined : Number(l.unitCost),
    })),
  };
}

/** Mirrors QuotationService.recompute (money rounded half-up to 2 decimals at each step). */
function computeTotals(h: HeaderDraft, lines: LineDraft[]) {
  let subtotal = 0;
  let lineCost = 0;
  for (const l of lines) {
    const qty = num(l.quantity);
    subtotal += r2(qty * num(l.unitPrice) * (1 - num(l.discountPct) / 100));
    lineCost += r2(num(l.unitCost) * qty);
  }
  subtotal = r2(subtotal);
  const shipping = num(h.shippingCharge), tooling = num(h.toolingCharge), packaging = num(h.packagingCharge);
  const discountAmount = r2(subtotal * (num(h.discountPct) / 100));
  const taxable = r2(subtotal - discountAmount + shipping + tooling + packaging);
  const tax = r2(taxable * (num(h.taxPct) / 100));
  const total = r2(taxable + tax);
  const estimatedCost = r2(lineCost + shipping + tooling + packaging);
  return { subtotal, discountAmount, shipping, tooling, packaging, taxable, tax, total, estimatedCost, marginPct: total > 0 ? r2(((total - estimatedCost) / total) * 100) : 0 };
}

function lineTotal(l: LineDraft): number {
  return r2(num(l.quantity) * num(l.unitPrice) * (1 - num(l.discountPct) / 100));
}

function validate(h: HeaderDraft, lines: LineDraft[], isEdit: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (!isEdit && !h.customerId) e.customerId = 'Choose the customer this quotation is for.';
  const pct = (key: HeaderKey, label: string) => { const v = Number(h[key]); if (h[key].trim() === '' || !Number.isFinite(v) || v < 0 || v > 100) e[key] = `${label} must be between 0 and 100.`; };
  pct('discountPct', 'Discount'); pct('taxPct', 'Tax');
  for (const [key, label] of [['shippingCharge', 'Shipping charge'], ['toolingCharge', 'Tooling charge'], ['packagingCharge', 'Packaging charge']] as Array<[HeaderKey, string]>) {
    const v = Number(h[key]);
    if (h[key].trim() === '' || !Number.isFinite(v) || v < 0) e[key] = `${label} must be zero or more.`;
  }
  for (const [key, label] of [['paymentTermsDays', 'Payment terms'], ['deliveryDays', 'Delivery days'], ['targetMarginPct', 'Target margin']] as Array<[HeaderKey, string]>) {
    if (h[key].trim() !== '' && (!Number.isFinite(Number(h[key])) || Number(h[key]) < 0)) e[key] = `${label} must be zero or more.`;
  }
  if (!lines.length) e.lines = 'Add at least one line item before saving.';
  for (const l of lines) {
    const p = `${l.key}.`;
    if (!l.productId && !l.description.trim()) e[`${p}description`] = 'Describe the item or pick a product.';
    const qty = Number(l.quantity);
    if (l.quantity.trim() === '' || !Number.isFinite(qty) || qty <= 0) e[`${p}quantity`] = 'Quantity must be above zero.';
    const price = Number(l.unitPrice);
    if (l.unitPrice.trim() === '' || !Number.isFinite(price) || price < 0) e[`${p}unitPrice`] = 'Enter a unit price (0 or more).';
    const d = Number(l.discountPct);
    if (l.discountPct.trim() === '' || !Number.isFinite(d) || d < 0 || d > 100) e[`${p}discountPct`] = 'Between 0 and 100.';
    if (l.unitCost.trim() !== '' && (!Number.isFinite(Number(l.unitCost)) || Number(l.unitCost) < 0)) e[`${p}unitCost`] = 'Unit cost cannot be negative.';
  }
  return e;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Search-as-you-type picker backed by a list endpoint. */
function Picker<T extends { id: string }>({ value, onPick, queryKey, load, itemLabel, itemSub, placeholder, disabled }: {
  value: string; onPick: (item: T | null) => void; queryKey: unknown[]; load: (q: string) => Promise<{ data: T[] }>;
  itemLabel: (item: T) => string; itemSub?: (item: T) => string; placeholder?: string; disabled?: boolean;
}) {
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const dq = useDebounced(typed, 250);
  const results = useQuery({ queryKey: [...queryKey, dq], queryFn: () => load(dq), enabled: open, staleTime: 60_000 });
  const items = results.data?.data ?? [];
  const choose = (item: T | null) => { onPick(item); setOpen(false); setTyped(''); };
  return (
    <div className="relative">
      <Input
        role="combobox" aria-expanded={open} aria-autocomplete="list" autoComplete="off" disabled={disabled} placeholder={placeholder}
        value={open ? typed : value}
        onFocus={() => { setTyped(''); setActive(0); setOpen(true); }}
        onChange={(e) => { setTyped(e.target.value); setActive(0); setOpen(true); }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, Math.max(0, items.length - 1))); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter' && open) { e.preventDefault(); if (items[active]) choose(items[active]); }
          else if (e.key === 'Escape') { setOpen(false); }
        }}
      />
      {open && (
        <ul role="listbox" className="pop absolute z-30 mt-1 max-h-64 w-full overflow-y-auto border border-white/[0.1] bg-af-raised shadow-pop">
          {results.isLoading && <li className="px-3 py-2.5 text-[12.5px] text-slate-500">Searching…</li>}
          {!results.isLoading && !items.length && <li className="px-3 py-2.5 text-[12.5px] text-slate-500">No matches.</li>}
          {items.map((it, i) => (
            <li key={it.id} role="option" aria-selected={i === active} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => choose(it)}
              className={`cursor-pointer px-3 py-2 transition ${i === active ? 'bg-brand-700/60 text-white' : 'text-slate-300'}`}>
              <p className="truncate text-[13px] font-medium">{itemLabel(it)}</p>
              {itemSub && <p className="truncate text-[11.5px] text-slate-500">{itemSub(it)}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TotalRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${muted ? 'text-slate-500' : 'text-slate-300'}`}>
      <dt>{label}</dt><dd className="tabular">{value}</dd>
    </div>
  );
}

const gradeOf = (p: Product) => p.specification?.match(/^Material:\s*(.+)$/i)?.[1]?.trim() ?? '';

export default function QuotationEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const sector = profileFor(user?.organization?.industry);
  const { push } = useToast();
  const writable = can(user?.permissions, 'quotations:write');
  const isEdit = Boolean(id);
  const orgCurrency = user?.organization?.currency ?? 'INR';

  const [header, setHeader] = useState<HeaderDraft>(() => ({
    customerId: '', currency: '', discountPct: '0', taxPct: '0', shippingCharge: '0', toolingCharge: '0', packagingCharge: '0',
    validUntil: dayjs().add(30, 'day').format('YYYY-MM-DD'), paymentTermsDays: '', deliveryDays: '', deliveryLocation: '', incoterms: '',
    freightResponsibility: 'SELLER', packagingInstructions: '', termsText: '', revisionNote: '',
    targetMarginPct: user?.organization?.defaultProfitMarginPct != null ? String(user.organization.defaultProfitMarginPct) : '',
  }));
  const [lines, setLines] = useState<LineDraft[]>(() => [blankLine()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [openSpecs, setOpenSpecs] = useState<Record<string, boolean>>({});
  const [pickedCustomer, setPickedCustomer] = useState<Customer | null>(null);
  const [reviseNote, setReviseNote] = useState('');
  const hydratedFor = useRef<string | null>(null);

  const existing = useQuery({ queryKey: ['quotations', id], queryFn: () => api.get<QuotationDetail>(`/quotations/${id ?? ''}`), enabled: isEdit });
  const detail = existing.data?.data;
  const presetId = isEdit ? '' : searchParams.get('customerId') ?? '';
  const preset = useQuery({ queryKey: ['customers', presetId], queryFn: () => api.get<Customer>(`/customers/${presetId}`), enabled: Boolean(presetId) });

  const hydrate = (d: QuotationDetail) => {
    hydratedFor.current = d.current.id;
    const { header: h, lines: ls } = fromDetail(d);
    setHeader(h);
    setLines(ls.length ? ls : [blankLine()]);
    setErrors({});
  };
  // Populate the editor once per loaded version; later refetches must not overwrite unsaved edits.
  useEffect(() => { if (detail && hydratedFor.current !== detail.current.id && detail.current.status === 'DRAFT') hydrate(detail); }, [detail]);
  useEffect(() => {
    const c = preset.data?.data;
    if (!c) return;
    setPickedCustomer(c);
    setHeader((h) => ({ ...h, customerId: c.id, currency: h.currency || c.currency, paymentTermsDays: h.paymentTermsDays || String(c.paymentTermsDays) }));
  }, [preset.data]);

  const create = useAction((vars: { customerId: string; version: VersionInput }) => api.post<QuotationDetail>('/quotations', vars), { success: 'Quotation saved as draft', invalidate: ['quotations'] });
  const update = useAction((body: VersionInput) => api.put<QuotationDetail>(`/quotations/${id ?? ''}`, body), { success: 'Draft saved', invalidate: ['quotations'] });
  const submit = useAction((qid: string) => api.post<QuotationDetail>(`/quotations/${qid}/submit`), {
    invalidate: ['quotations'], success: (r) => (r.current.status === 'PENDING_APPROVAL' ? 'Quotation submitted for approval' : 'Quotation submitted — approved, no approval rule applied'),
  });
  const revise = useAction((note: string) => api.post<QuotationDetail>(`/quotations/${id ?? ''}/revise`, { note }), { success: 'Revision created — adjust the new draft and save', invalidate: ['quotations'] });
  const busy = create.loading || update.loading || submit.loading || revise.loading;

  const setH = (k: HeaderKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setHeader((h) => ({ ...h, [k]: e.target.value }));
  const setLine = (key: string, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pickProduct = (key: string, p: Product | null) => setLines((ls) => ls.map((l) => {
    if (l.key !== key) return l;
    if (!p) return { ...l, productId: undefined, productLabel: '' };
    return {
      ...l, productId: p.id, productLabel: `${p.code} · ${p.name}`, unitCost: String(r2(productUnitCost(p))),
      description: l.description.trim() ? l.description : p.name, partNumber: l.partNumber.trim() ? l.partNumber : p.code, unit: l.unit || p.unit,
      materialGrade: l.materialGrade.trim() ? l.materialGrade : gradeOf(p), drawingNumber: l.drawingNumber.trim() ? l.drawingNumber : p.drawingNumber ?? '',
      drawingRevision: l.drawingRevision.trim() ? l.drawingRevision : p.drawingRevision ?? '', tolerances: l.tolerances.trim() ? l.tolerances : p.tolerances ?? '',
      finish: l.finish.trim() ? l.finish : p.finish ?? '',
    };
  }));

  const persist = async (): Promise<QuotationDetail | undefined> => {
    const errs = validate(header, lines, isEdit);
    setErrors(errs);
    if (Object.keys(errs).length) { push('error', Object.keys(errs).length === 1 ? Object.values(errs)[0] : `Please correct the ${Object.keys(errs).length} highlighted fields.`); return undefined; }
    const version = toVersion(header, lines);
    return isEdit ? update.run(version) : create.run({ customerId: header.customerId, version });
  };
  const save = async () => { const d = await persist(); if (d) navigate(`/quotations/${d.quotation.id}`); };
  const saveAndSubmit = async () => {
    const d = await persist();
    if (!d) return;
    const s = await submit.run(d.quotation.id);
    navigate(s ? `/quotations/${s.quotation.id}` : `/quotations/${d.quotation.id}`);
  };
  const backTo = isEdit ? `/quotations/${id}` : '/quotations';
  const title = isEdit ? (detail ? `Edit ${detail.quotation.number}` : 'Edit quotation') : 'New quotation';

  if (!writable) {
    return (
      <div>
        <PageHeader title={title} />
        <ErrorState message="Your role does not include permission to create or edit quotations." />
        <Link to="/quotations" className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-300 hover:text-brand-200"><ArrowLeft className="h-3.5 w-3.5" />Back to quotations</Link>
      </div>
    );
  }
  if (isEdit && existing.error) {
    return (
      <div>
        <PageHeader title={title} />
        <ErrorState message={existing.error.message} onRetry={() => void existing.refetch()} />
        <Link to="/quotations" className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-300 hover:text-brand-200"><ArrowLeft className="h-3.5 w-3.5" />Back to quotations</Link>
      </div>
    );
  }
  if (isEdit && !detail) return <div><PageHeader title={title} /><LoadingBlock label="Loading quotation…" /></div>;

  const needsRevision = isEdit && detail && detail.current.status !== 'DRAFT';
  const money = (x: number) => fmtMoney(x, header.currency || orgCurrency);
  const t = computeTotals(header, lines);
  const target = header.targetMarginPct.trim() === '' ? null : Number(header.targetMarginPct);
  const onTarget = target == null || t.marginPct >= target;
  const customerLabel = isEdit && detail ? (detail.customer ? `${detail.customer.name} (${detail.customer.code})` : 'Customer unavailable') : pickedCustomer ? `${pickedCustomer.name} (${pickedCustomer.code})` : '';

  return (
    <div>
      <PageHeader
        title={title}
        breadcrumb={<Crumb><Link to="/quotations" className="transition hover:text-slate-200">Quotations</Link></Crumb>}
        subtitle={needsRevision ? `${detail.quotation.number} version ${detail.current.version} is ${humanize(detail.current.status).toLowerCase()} and cannot be edited directly.` : 'Draft quotation — totals update as you type and are recalculated by RevCheck when saved.'}
        actions={needsRevision ? undefined : (
          <>
            <Button variant="secondary" onClick={() => navigate(backTo)}>Cancel</Button>
            <Button variant="secondary" type="submit" form="quotation-form" loading={busy} disabled={submit.loading}>Save draft</Button>
            <Button type="button" onClick={() => void saveAndSubmit()} loading={submit.loading} disabled={create.loading || update.loading}>Save &amp; submit</Button>
          </>
        )}
      />

      {needsRevision && detail && (
        <SectionCard title={`Create revision ${detail.quotation.currentVersion + 1}`} subtitle="The current version is preserved unchanged; a new draft copies its lines and terms." className="max-w-2xl">
          <Field label="Revision note" hint="What the customer asked to change — kept on the new version">
            <Textarea value={reviseNote} onChange={(e) => setReviseNote(e.target.value)} className="min-h-[84px]" placeholder="Customer requested a lower quantity on line 2…" />
          </Field>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => { void revise.run(reviseNote.trim()).then((r) => { if (r) hydrate(r); }); }} loading={revise.loading}>Create revision</Button>
            <Button variant="secondary" onClick={() => navigate(`/quotations/${id}`)}>Back to quotation</Button>
          </div>
        </SectionCard>
      )}

      {!needsRevision && (
        <form id="quotation-form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}
          onKeyDown={(e) => { const tag = (e.target as HTMLElement).tagName; if (e.key === 'Enter' && tag === 'INPUT') e.preventDefault(); }}>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-4">
              <SectionCard title="Quotation details" subtitle="Commercial terms saved with this version">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <Field label="Customer" required error={errors.customerId} hint={isEdit ? 'The customer is fixed once the quotation exists' : undefined}>
                    {isEdit ? <Input value={customerLabel} disabled /> : (
                      <Picker<Customer>
                        value={customerLabel} placeholder="Search by name or code…" queryKey={['customers', 'picker']}
                        load={(q) => api.get<Customer[]>('/customers', { page: 1, pageSize: 20, q: q || undefined })}
                        itemLabel={(c) => `${c.name} (${c.code})`} itemSub={(c) => [c.email, c.currency].filter(Boolean).join(' · ')}
                        onPick={(c) => { setPickedCustomer(c); setHeader((h) => ({ ...h, customerId: c?.id ?? '', currency: h.currency || c?.currency || '', paymentTermsDays: h.paymentTermsDays || (c ? String(c.paymentTermsDays) : '') })); }}
                      />
                    )}
                  </Field>
                  <Field label="Currency"><Select value={header.currency} onChange={setH('currency')}><option value="">— customer default —</option>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
                  <Field label="Target margin" error={errors.targetMarginPct} hint="From your organisation settings">
                    <div className="relative"><Input type="number" min={0} step="any" value={header.targetMarginPct} onChange={setH('targetMarginPct')} className="tabular pr-8" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">%</span></div>
                  </Field>
                  <Field label="Valid until"><Input type="date" value={header.validUntil} onChange={setH('validUntil')} /></Field>
                  <Field label="Payment terms" error={errors.paymentTermsDays} hint="Days from invoice date">
                    <div className="relative"><Input type="number" min={0} step={1} value={header.paymentTermsDays} onChange={setH('paymentTermsDays')} className="pr-12" placeholder="30" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">days</span></div>
                  </Field>
                  <Field label="Delivery" error={errors.deliveryDays} hint="Days until delivery">
                    <div className="relative"><Input type="number" min={0} step={1} value={header.deliveryDays} onChange={setH('deliveryDays')} className="pr-12" placeholder="45" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">days</span></div>
                  </Field>
                  <Field label="Delivery location"><Input value={header.deliveryLocation} onChange={setH('deliveryLocation')} placeholder="Coimbatore warehouse" /></Field>
                  <Field label="Incoterms"><Input value={header.incoterms} onChange={setH('incoterms')} placeholder="DAP Coimbatore" /></Field>
                  <Field label="Freight responsibility">
                    <Select value={header.freightResponsibility} onChange={setH('freightResponsibility')}><option value="SELLER">Seller</option><option value="BUYER">Buyer</option></Select>
                  </Field>
                  <Field label="Header discount" error={errors.discountPct} hint="Applied to the subtotal, before charges">
                    <div className="relative"><Input type="number" min={0} max={100} step="any" value={header.discountPct} onChange={setH('discountPct')} className="tabular pr-8" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">%</span></div>
                  </Field>
                  <Field label="Tax" error={errors.taxPct} hint="Applied to the discounted subtotal plus charges">
                    <div className="relative"><Input type="number" min={0} max={100} step="any" value={header.taxPct} onChange={setH('taxPct')} className="tabular pr-8" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">%</span></div>
                  </Field>
                  <Field label="Shipping charge" error={errors.shippingCharge}><Input type="number" min={0} step="any" value={header.shippingCharge} onChange={setH('shippingCharge')} className="tabular" /></Field>
                  <Field label="Tooling charge" error={errors.toolingCharge}><Input type="number" min={0} step="any" value={header.toolingCharge} onChange={setH('toolingCharge')} className="tabular" /></Field>
                  <Field label="Packaging charge" error={errors.packagingCharge}><Input type="number" min={0} step="any" value={header.packagingCharge} onChange={setH('packagingCharge')} className="tabular" /></Field>
                  <Field label="Revision note" hint={isEdit ? 'Shown on this version' : 'Optional note kept on the first version'}>
                    <Input value={header.revisionNote} onChange={setH('revisionNote')} />
                  </Field>
                  <Field label="Packaging instructions"><Textarea value={header.packagingInstructions} onChange={setH('packagingInstructions')} className="min-h-[64px]" placeholder="Standard packing" /></Field>
                  <div className="sm:col-span-2 xl:col-span-2"><Field label="Terms"><Textarea value={header.termsText} onChange={setH('termsText')} className="min-h-[64px]" placeholder="Payment 30 days from invoice date. Prices valid for 30 days." /></Field></div>
                </div>
              </SectionCard>

              <SectionCard title="Line items" subtitle={`${lines.length} line${lines.length === 1 ? '' : 's'} · pick a product to fill its description, part number and unit cost`}
                actions={<Button type="button" size="sm" variant="secondary" onClick={() => { setLines((ls) => [...ls, blankLine()]); }}><Plus className="h-3.5 w-3.5" />Add line</Button>}>
                <LineImport scope={user?.organizationId + ':quote:'+user?.id} currency={header.currency || orgCurrency} onApply={rows=>setLines(previous=>{
                const initial=blankLine();
                const pristine=previous.length===1 && Object.entries(previous[0]).every(([k,v])=>k==='key' || v===initial[k as keyof typeof initial]);
                return [...(pristine ? [] : previous), ...rows.map(row=>({ ...blankLine(), ...row }))];
              })}/>
              {errors.lines && <p className="mb-3 text-[12.5px] font-medium text-rose-400" role="alert">{errors.lines}</p>}
                <div className="space-y-3">
                  {lines.map((l, idx) => {
                    const p = `${l.key}.`;
                    const specsOpen = Boolean(openSpecs[l.key]);
                    const hasSpecs = Boolean(l.materialGrade || l.drawingNumber || l.drawingRevision || l.tolerances || l.finish || l.processNotes);
                    return (
                      <div key={l.key} className="border border-white/[0.08] bg-white/[0.02] p-4">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <p className="section-label">Line {idx + 1}</p>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label={`Remove line ${idx + 1}`}><Trash2 className="h-3.5 w-3.5" />Remove</Button>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-12">
                          <div className="xl:col-span-3">
                            <Field label="Product" hint="Search by code or name">
                              <Picker<Product> key={l.key} value={l.productLabel} placeholder="Search products…" queryKey={['products', 'picker']}
                                load={(q) => api.get<Product[]>('/products', { page: 1, pageSize: 20, q: q || undefined })}
                                itemLabel={(x) => `${x.code} · ${x.name}`} itemSub={(x) => [x.category, x.unit].filter(Boolean).join(' · ')}
                                onPick={(x) => pickProduct(l.key, x)} />
                            </Field>
                          </div>
                          <div className="xl:col-span-3"><Field label="Description" required error={errors[`${p}description`]}><Input value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} /></Field></div>
                          <div className="xl:col-span-2"><Field label={sector.part}><Input value={l.partNumber} onChange={(e) => setLine(l.key, { partNumber: e.target.value })} className="font-mono" /></Field></div>
                          <div className="xl:col-span-2"><Field label="Customer part no."><Input value={l.customerPartNumber} onChange={(e) => setLine(l.key, { customerPartNumber: e.target.value })} className="font-mono" /></Field></div>
                          <div className="xl:col-span-2">
                            <Field label="Unit">
                              <Select value={l.unit} onChange={(e) => setLine(l.key, { unit: e.target.value })}>{[...new Set([...UNITS, l.unit])].map((u) => <option key={u} value={u}>{u}</option>)}</Select>
                            </Field>
                          </div>
                          <div className="xl:col-span-2"><Field label="Quantity" required error={errors[`${p}quantity`]}><Input type="number" min={0} step="any" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} className="tabular" /></Field></div>
                          <div className="xl:col-span-2"><Field label="Unit price" required error={errors[`${p}unitPrice`]}><Input type="number" min={0} step="any" value={l.unitPrice} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} className="tabular" /></Field></div>
                          <div className="xl:col-span-2"><Field label="Line discount" error={errors[`${p}discountPct`]}><div className="relative"><Input type="number" min={0} max={100} step="any" value={l.discountPct} onChange={(e) => setLine(l.key, { discountPct: e.target.value })} className="tabular pr-8" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-500">%</span></div></Field></div>
                          <div className="xl:col-span-3"><Field label="Unit cost" error={errors[`${p}unitCost`]} hint="Defaults to the product's standard cost"><Input type="number" min={0} step="any" value={l.unitCost} onChange={(e) => setLine(l.key, { unitCost: e.target.value })} className="tabular" placeholder="0" /></Field></div>
                          <div className="flex items-end xl:col-span-3">
                            <div className="flex w-full items-baseline justify-between border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                              <span className="section-label">Line total</span>
                              <span className="tabular text-[14px] font-semibold text-slate-50">{money(lineTotal(l))}</span>
                            </div>
                          </div>
                          <div className="sm:col-span-2 xl:col-span-12">
                            <button type="button" onClick={() => setOpenSpecs((s) => ({ ...s, [l.key]: !specsOpen }))} aria-expanded={specsOpen}
                              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-400 transition hover:text-slate-100">
                              {specsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                              Specifications{hasSpecs && !specsOpen && <span className="h-1.5 w-1.5 bg-brand-400" aria-label="filled" />}
                            </button>
                            {specsOpen && (
                              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
                                <Field label={sector.grade}><Input value={l.materialGrade} onChange={(e) => setLine(l.key, { materialGrade: e.target.value })} placeholder="EN19" /></Field>
                                <Field label={sector.document}><Input value={l.drawingNumber} onChange={(e) => setLine(l.key, { drawingNumber: e.target.value })} className="font-mono" /></Field>
                                <Field label={sector.revision}><Input value={l.drawingRevision} onChange={(e) => setLine(l.key, { drawingRevision: e.target.value })} className="font-mono" placeholder="V1" /></Field>
                                <Field label={sector.tolerance}><Input value={l.tolerances} onChange={(e) => setLine(l.key, { tolerances: e.target.value })} placeholder={sector.tolerance} /></Field>
                                <Field label={sector.finish}><Input value={l.finish} onChange={(e) => setLine(l.key, { finish: e.target.value })} placeholder={sector.finish} /></Field>
                                <Field label="Process notes"><Input value={l.processNotes} onChange={(e) => setLine(l.key, { processNotes: e.target.value })} /></Field>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {!lines.length && <p className="py-6 text-center text-[12.5px] text-slate-500">All lines removed — add a line to quote something.</p>}
              </SectionCard>
            </div>

            <div className="space-y-3 xl:sticky xl:top-6 xl:self-start">
              <SectionCard title="Totals" actions={<LiveDot label="Live preview" />}>
                <dl className="space-y-2 text-[13px]">
                  <TotalRow label="Subtotal" value={money(t.subtotal)} />
                  <TotalRow label={`Header discount (${fmtPct(num(header.discountPct), 2)})`} value={`− ${money(t.discountAmount)}`} />
                  <TotalRow label="Shipping" value={money(t.shipping)} />
                  <TotalRow label="Tooling" value={money(t.tooling)} />
                  <TotalRow label="Packaging" value={money(t.packaging)} />
                  <TotalRow label={`Tax (${fmtPct(num(header.taxPct), 2)})`} value={money(t.tax)} />
                </dl>
                <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-3">
                  <span className="text-[13.5px] font-semibold text-slate-100">Total</span>
                  <span className="tabular text-[20px] font-semibold text-slate-50">{money(t.total)}</span>
                </div>
                <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
                  <div className="flex items-baseline justify-between">
                    <p className="section-label">Gross margin</p>
                    <Badge className="bg-amber-500/10 text-amber-300 ring-amber-400/25">estimate (preview)</Badge>
                  </div>
                  <ProgressBar value={Math.min(100, Math.max(0, t.marginPct))} tone={onTarget ? 'success' : 'warning'} label={fmtPct(t.marginPct, 2)} />
                  <p className="text-[12px] text-slate-500">
                    Estimated cost <span className="tabular text-slate-300">{money(t.estimatedCost)}</span>
                    {target != null && <> · target <span className={`tabular ${onTarget ? 'text-emerald-300' : 'text-amber-300'}`}>{fmtPct(target, 2)}</span></>}
                  </p>
                </div>
              </SectionCard>
              <HelpTip summary="How the preview is calculated">
                Line total = quantity × unit price × (1 − line discount). The header discount applies to the subtotal; tax applies to the discounted subtotal plus shipping, tooling and packaging charges.
                The estimated margin uses each line's unit cost. These figures are a preview — RevCheck recalculates every amount on the server when the draft is saved, and the saved values are the ones that apply.
              </HelpTip>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
