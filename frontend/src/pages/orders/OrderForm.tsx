import BatchOrders from './BatchOrders';
import ScheduleCheck from '../../components/ScheduleCheck';
import { orderPreview, lineAmount } from '../../lib/orderPreview';
import PackSettings from './PackSettings';
import LineImport from '../../components/LineImport';
import OrderReview from '../../components/OrderReview';
import { profileFor } from '../../lib/industries';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { Button, PageHeader, Field, Input, Select, Textarea, ErrorState, LoadingBlock } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../stores/auth';
import { fmtMoney, fmtNum } from '../../lib/format';

interface Product { id: string; code: string; name: string; unit: string; standardCost?: number; labourCost?: number; machineCost?: number; toolingCost?: number; packagingCost?: number; subcontractCost?: number; overheadPct?: number }
interface Customer { id: string; name: string; code: string; currency?: string; paymentTermsDays?: number }
interface QuotationOption { id: string; number: string; currency: string; customerId: string; version: number }
interface LineInput { productId?: string; description: string; partNumber?: string; customerPartNumber?: string; materialGrade?: string; drawingNumber?: string; drawingRevision?: string; tolerances?: string; finish?: string; processNotes?: string; quantity: string; unit: string; unitPrice: string; discountPct: string; unitCost?: string }
interface OrderInput { customerId: string; number: string; revisionLabel?: string; currency: string; orderDate: string; paymentTermsDays: string; deliveryDate?: string; deliveryDays?: string; deliveryLocation?: string; incoterms?: string; freightResponsibility?: string; packagingInstructions?: string; requiresPartialShipment: boolean; notes?: string; discountPct: string; taxPct: string; quotationId?: string; lines: LineInput[] }

const emptyLine = (): LineInput => ({ description: '', unit: 'PCS', quantity: '1', unitPrice: '0', discountPct: '0' });
const num = (v?: string) => (v === undefined || v.trim() === '' ? undefined : v);

export default function OrderForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const sector = profileFor(user?.organization?.industry);
  const currencyDefault = user?.organization?.currency ?? 'INR';
  const editing = Boolean(id);
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<Omit<OrderInput, 'lines'>>({ customerId: '', number: '', revisionLabel: '', currency: currencyDefault, orderDate: today, paymentTermsDays: '30', deliveryDays: '45', deliveryLocation: '', incoterms: 'DAP', freightResponsibility: 'SELLER', packagingInstructions: '', requiresPartialShipment: false, notes: '', discountPct: '0', taxPct: '18', quotationId: '' });
  const [lines, setLines] = useState<LineInput[]>([emptyLine()]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const customers = useQuery({ queryKey: ['customers', 'options'], queryFn: () => api.get<Customer[]>('/customers', { pageSize: 100 }) });
  const products = useQuery({ queryKey: ['products', 'options'], queryFn: () => api.get<Product[]>('/products', { pageSize: 100 }) });
  const quotations = useQuery({ queryKey: ['accepted-quotes', form.customerId], queryFn: () => api.get<QuotationOption[]>('/orders/accepted-quotes', { customerId: form.customerId }), enabled: !!form.customerId });
  const existing = useQuery({ queryKey: ['order', id], queryFn: () => api.get<{ order: Record<string, unknown>; lines: Array<Record<string, unknown>> }>(`/orders/${id}`), enabled: editing });

  useEffect(() => {
    if (!existing.data?.data) return;
    const o = existing.data.data.order as Record<string, unknown>;
    const l = existing.data.data.lines as Array<Record<string, unknown>>;
    const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
    setForm({ customerId: str(o.customerId), number: str(o.number), revisionLabel: str(o.revisionLabel), currency: str(o.currency) || currencyDefault, orderDate: str(o.orderDate) || today, paymentTermsDays: str(o.paymentTermsDays ?? '30'), deliveryDate: str(o.deliveryDate), deliveryDays: str(o.deliveryDays ?? ''), deliveryLocation: str(o.deliveryLocation), incoterms: str(o.incoterms), freightResponsibility: str(o.freightResponsibility), packagingInstructions: str(o.packagingInstructions), requiresPartialShipment: Boolean(o.requiresPartialShipment), notes: str(o.notes), discountPct: str(o.discountPct ?? '0'), taxPct: str(o.taxPct ?? '18'), quotationId: o.agreedVersion ? str(o.quotationId) + '/' + str(o.agreedVersion) : '' });
    setLines(l.length ? l.map((x) => ({ productId: str(x.productId) || undefined, description: str(x.description), partNumber: str(x.partNumber), customerPartNumber: str(x.customerPartNumber), materialGrade: str(x.materialGrade), drawingNumber: str(x.drawingNumber), drawingRevision: str(x.drawingRevision), tolerances: str(x.tolerances), finish: str(x.finish), processNotes: str(x.processNotes), quantity: str(x.quantity), unit: str(x.unit) || 'PCS', unitPrice: str(x.unitPrice), discountPct: str(x.discountPct ?? '0') })) : [emptyLine()]);
  }, [existing.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const setLine = (i: number, k: keyof LineInput, v: string) => setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, [k]: v } : l)));

  const productMap = useMemo(() => new Map((products.data?.data ?? []).map((p) => [p.id, p])), [products.data]);
  const pickProduct = (i: number, pid: string) => {
    const p = productMap.get(pid);
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, productId: pid, description: l.description || p?.name || '', partNumber: l.partNumber || p?.code || '', unit: l.unit || p?.unit || 'PCS' } : l)));
  };

  const {subtotal,tax,total} = orderPreview(lines,form.discountPct,form.taxPct);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.customerId) e.customerId = 'Select a customer';
    if (!form.number.trim()) e.number = 'Order number is required';
    if (!form.orderDate) e.orderDate = 'Order date is required';
    const bad = lines.findIndex((l) => !l.description.trim());
    if (bad >= 0) e[`line.${bad}.description`] = 'Description is required';
    if (lines.some((l) => Number(l.quantity) <= 0)) e.lines = 'Each line needs a quantity greater than zero';
    if (lines.some(l=>!l.unit.trim() || !l.unitPrice.trim() || Number(l.unitPrice)<0 || Number(l.discountPct)<0 || Number(l.discountPct)>100))
      e.lines = 'Enter a unit, a non-negative price and a discount between 0 and 100%.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const payload = (): OrderInput => ({
    ...form,
    paymentTermsDays: num(form.paymentTermsDays) as string,
    deliveryDays: (num(form.deliveryDays) ?? undefined) as string | undefined,
    discountPct: form.discountPct || '0',
    taxPct: form.taxPct || '0',
    quotationId: form.quotationId?.split("/")[0] || undefined,
    lines: lines.map((l) => ({ ...l, unitCost: l.unitCost || undefined, quantity: l.quantity || '0', unitPrice: l.unitPrice || '0', discountPct: l.discountPct || '0', productId: l.productId || undefined })),
  });

  const save = useAction(async (input: OrderInput) => (editing ? api.put(`/orders/${id}`, input) : api.post('/orders' + (input.quotationId ? '?version=' + form.quotationId?.split('/')[1] : ''), input)), {
    success: editing ? 'Order updated' : 'Purchase order created', invalidate: ['orders'],
    onError: () => undefined,
  });
  const revise = useAction(async (input: OrderInput) => api.post(`/orders/${id}/revisions`, input), { success: 'New revision recorded', invalidate: ['orders', 'order'] });

  const onSubmit = async (asRevision?: boolean) => {
    if (!validate()) return;
    const res = asRevision ? await revise.run(payload()) : await save.run(payload());
    const rid = (res as { data?: { id?: string } } | undefined)?.data?.id;
    if (rid) navigate(`/orders/${rid}`);
  };

  if (editing && existing.isLoading) return <LoadingBlock label="Loading order" />;
  if (editing && existing.error) return <ErrorState message={existing.error.message} onRetry={() => void existing.refetch()} />;

  return (
    <div>
      <PageHeader
        title={editing ? `Edit ${String(form.number || 'order')}` : 'New purchase order'}
        subtitle={editing ? 'Header corrections apply to the current revision. Use "Save as new revision" when the customer has sent changed terms.' : 'Record the customer order exactly as received. RevCheck compares it against the approved quotation in the next step.'}
        breadcrumb={<Link to="/orders" className="inline-flex items-center gap-1 text-slate-400 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> Purchase orders</Link>}
        actions={<Button variant="secondary" onClick={() => navigate(-1)}>Cancel</Button>}
      />
      <OrderReview industry={user?.organization?.industry} />
      <ScheduleCheck key={user?.organizationId} industry={user?.organization?.industry}/>
      <form onSubmit={(e) => { e.preventDefault(); void onSubmit(); }} className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <div className="card p-6">
            <h3 className="mb-4 text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Order header</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Customer" required error={errors.customerId}>
                <Select value={form.customerId ?? ''} onChange={(e) => { const c = customers.data?.data?.find((x) => x.id === e.target.value); set('customerId', e.target.value); set('quotationId', ''); if (c?.paymentTermsDays) set('paymentTermsDays', String(c.paymentTermsDays)); if (c?.currency) set('currency', c.currency); }}>
                  <option value="">Select customer…</option>
                  {(customers.data?.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                </Select>
              </Field>
              <Field label="Customer PO number" required error={errors.number}><Input value={form.number ?? ''} onChange={(e) => set('number', e.target.value)} placeholder="PO-2026-1042" /></Field>
              <Field label="Revision label" hint="Leave blank for the original order"><Input value={form.revisionLabel ?? ''} onChange={(e) => set('revisionLabel', e.target.value)} placeholder="R1" /></Field>
              <Field label="Order date" required error={errors.orderDate}><Input type="date" value={form.orderDate ?? ''} onChange={(e) => set('orderDate', e.target.value)} /></Field>
              <Field label="Currency"><Select value={form.currency ?? ''} onChange={(e) => set('currency', e.target.value)}>{['INR', 'USD', 'EUR', 'GBP', 'AED'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
              <Field label="Payment terms (days)"><Input type="number" min="0" value={form.paymentTermsDays ?? ''} onChange={(e) => set('paymentTermsDays', e.target.value)} /></Field>
              <Field label="Delivery days"><Input type="number" min="0" value={form.deliveryDays ?? ''} onChange={(e) => set('deliveryDays', e.target.value)} /></Field>
              <Field label="Delivery date"><Input type="date" value={form.deliveryDate ?? ''} onChange={(e) => set('deliveryDate', e.target.value)} /></Field>
              <Field label="Incoterms"><Input value={form.incoterms ?? ''} onChange={(e) => set('incoterms', e.target.value)} placeholder="DAP Coimbatore" /></Field>
              <Field label="Delivery location"><Input value={form.deliveryLocation ?? ''} onChange={(e) => set('deliveryLocation', e.target.value)} /></Field>
              <Field label="Freight responsibility"><Select value={form.freightResponsibility ?? ''} onChange={(e) => set('freightResponsibility', e.target.value)}><option value="SELLER">Seller</option><option value="BUYER">Buyer</option></Select></Field>
              <Field label="Discount %"><Input type="number" step="0.01" min="0" value={form.discountPct ?? ''} onChange={(e) => set('discountPct', e.target.value)} /></Field>
              <Field label="Tax %"><Input type="number" step="0.01" min="0" value={form.taxPct ?? ''} onChange={(e) => set('taxPct', e.target.value)} /></Field>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Packaging instructions"><Input value={form.packagingInstructions ?? ''} onChange={(e) => set('packagingInstructions', e.target.value)} /></Field>
              <Field label="Link accepted quotation" hint="Select the version agreed with the customer">
                <Select value={form.quotationId ?? ''} onChange={(e) => set('quotationId', e.target.value)} disabled={editing}>
                  <option value="">No quotation linked</option>
                  {(quotations.data?.data ?? []).filter((q) => !form.customerId || q.customerId === form.customerId).map((q) => <option key={q.id + '/' + q.version} value={q.id + '/' + q.version}>{q.number} · v{q.version} · {q.currency}</option>)}
                </Select>
              </Field>
              <Field label="Notes"><Textarea className="min-h-[38px]" value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field>
            </div>
            <label className="mt-3 flex items-center gap-2 text-[12.5px] text-slate-300"><input type="checkbox" checked={form.requiresPartialShipment} onChange={(e) => set('requiresPartialShipment', e.target.checked)} /> Partial shipments allowed</label>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
              <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Order lines</h3>
              <Button variant="secondary" size="sm" onClick={() => setLines((ls) => [...ls, emptyLine()])}><Plus className="h-3.5 w-3.5" /> Add line</Button>
            </div>
            {!editing && form.customerId && <BatchOrders key={form.customerId+form.currency} customerId={form.customerId}
              name={customers.data?.data?.find(c=>c.id===form.customerId)?.name || ''} currency={form.currency}/>}
            <LineImport scope={user?.organizationId + ':order:'+user?.id} currency={form.currency} onApply={rows=>setLines(previous=>{
                const initial=emptyLine();
                const pristine=previous.length===1 && Object.entries(previous[0]).every(([k,v])=>k==='key' || v===initial[k as keyof typeof initial]);
                return [...(pristine ? [] : previous), ...rows.map(row=>({ ...emptyLine(), ...row }))];
              })}/>
              {errors.lines && <p className="px-6 pt-3 text-[12px] font-medium text-rose-400">{errors.lines}</p>}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-white/[0.05] text-[12.5px]">
                <thead className="bg-white/[0.02] text-left">
                  <tr>
                    {['Product', 'Description', sector.part, sector.grade, sector.revision, 'Qty', 'Unit', 'Unit price', 'Disc. %', 'Line total', ''].map((h) => <th key={h} className="th whitespace-nowrap">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {lines.map((l, i) => (
                    <tr key={i} className="align-top">
                      <td className="td w-44"><Select aria-label="Product" value={l.productId ?? ''} onChange={(e) => pickProduct(i, e.target.value)}><option value="">—</option>{(products.data?.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</Select></td>
                      <td className="td w-56"><Input aria-label="Description" value={l.description ?? ''} onChange={(e) => setLine(i, 'description', e.target.value)} />{errors[`line.${i}.description`] && <p className="mt-1 text-[11px] text-rose-400">{errors[`line.${i}.description`]}</p>}</td>
                      <td className="td w-28"><Input aria-label={sector.part} value={l.partNumber ?? ''} onChange={(e) => setLine(i, 'partNumber', e.target.value)} /></td>
                      <td className="td w-28"><Input aria-label={sector.grade} value={l.materialGrade ?? ''} onChange={(e) => setLine(i, 'materialGrade', e.target.value)} /></td>
                      <td className="td w-24"><Input aria-label={sector.revision} value={l.drawingRevision ?? ''} onChange={(e) => setLine(i, 'drawingRevision', e.target.value)} />
                        <details className="mt-1 text-xs">
                          <summary className="cursor-pointer text-brand-400">Specs</summary>
                          {([['drawingNumber',sector.document],['tolerances',sector.tolerance],['finish',sector.finish]] as const).map(([k,label])=>
                            <Field key={k} label={label}><Input value={l[k] ?? ''} onChange={e=>setLine(i,k,e.target.value)} /></Field>)}
                          {l.unitCost !== undefined && <Field label="Imported unit cost"><Input type="number" min="0" step="0.0001" value={l.unitCost ?? ''} onChange={e=>setLine(i,'unitCost',e.target.value)}/></Field>}
                        </details></td>
                      <td className="td w-20"><Input aria-label="Quantity" type="number" min="0.0001" step="0.0001" value={l.quantity ?? ''} onChange={(e) => setLine(i, 'quantity', e.target.value)} /></td>
                      <td className="td w-20"><Input aria-label="Unit" value={l.unit ?? ''} onChange={(e) => setLine(i, 'unit', e.target.value)} /></td>
                      <td className="td w-28"><Input aria-label="Unit price" type="number" min="0" step="0.0001" value={l.unitPrice ?? ''} onChange={(e) => setLine(i, 'unitPrice', e.target.value)} /></td>
                      <td className="td w-20"><Input aria-label="Discount percent" type="number" min="0" step="0.01" value={l.discountPct ?? ''} onChange={(e) => setLine(i, 'discountPct', e.target.value)} /></td>
                      <td className="td w-32 text-right tabular font-semibold text-slate-100">{fmtMoney(lineAmount(l), form.currency)}</td>
                      <td className="td w-10"><Button variant="ghost" size="sm" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))}><Trash2 className="h-3.5 w-3.5" /></Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {form.customerId && lines.some(l=>l.partNumber?.trim()) &&
              <PackSettings key={form.customerId} customer={form.customerId} parts={lines.map(l=>l.partNumber?.trim() || '').filter(Boolean)} />}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-6">
            <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Totals</h3>
            <dl className="mt-4 space-y-3 text-[13px]">
              <div className="flex justify-between"><dt className="text-slate-400">Subtotal</dt><dd className="tabular font-medium text-slate-100">{fmtMoney(subtotal, form.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-400">Order discount ({form.discountPct || 0}%)</dt><dd className="tabular font-medium text-slate-100">{fmtMoney(subtotal * ((Number(form.discountPct) || 0) / 100), form.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-400">Tax ({form.taxPct || 0}%)</dt><dd className="tabular font-medium text-slate-100">{fmtMoney(tax, form.currency)}</dd></div>
              <div className="flex justify-between border-t border-white/[0.08] pt-3"><dt className="font-semibold text-slate-200">Order total</dt><dd className="tabular text-[16px] font-semibold text-slate-50">{fmtMoney(total, form.currency)}</dd></div>
            </dl>
            <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">Preview only. The saved order is the authoritative record and is what verification compares against the quotation.</p>
          </div>
          <div className="card p-6">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{lines.length} line{lines.length === 1 ? '' : 's'} · {fmtNum(lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0))} units</p>
            <p className="mt-2 text-[12px] text-slate-500">After saving, run verification from the order page to compare prices, quantities, terms and specifications with the linked quotation.</p>
            <div className="mt-4 flex flex-col gap-2">
              <Button type="submit" loading={save.loading}>{editing ? 'Save changes' : 'Create purchase order'}</Button>
              {editing && <Button type="button" variant="secondary" loading={revise.loading} onClick={() => void onSubmit(true)}>Save as new revision</Button>}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
