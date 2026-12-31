import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAction } from '../../hooks/useAction';
import { useAuth, can } from '../../stores/auth';
import {
  Badge, Button, ConfirmDialog, Crumb, ErrorState, Field, Input, KeyValue, LoadingBlock, Modal, PageHeader, SectionCard, Select, StatusBadge, Textarea,
} from '../../components/ui';
import { BarList, COLORS } from '../../components/ChartKit';
import { fmtDateTime, fmtMoney, fmtNum, fmtPct } from '../../lib/format';
import { COST_COMPONENTS, ProductForm, productUnitCost, type Product, type ProductRequest } from './ProductsList';
import type { Material } from './MaterialsList';
import type { Customer } from '../customers/CustomerDetail';

// ─── Response shapes (ProductController.ProductDetailView) ────────────────
export interface BomView { id: string; materialId?: string | null; materialName?: string; materialCode?: string; quantity: number; unit: string; notes?: string }
export interface ProductRevision { id: string; revision: string; drawingRevision?: string; changeSummary?: string; createdAt: string }
export interface ProductCustomerMapping { id: string; customerId: string; customerPartNumber?: string; customerDescription?: string; approvedPrice?: number | null; currency: string }
export interface ProductDetailView { product: Product; bom: BomView[]; revisions: ProductRevision[]; customerMappings: ProductCustomerMapping[] }

// ─── Request shapes (BomRequest / MappingRequest / RevisionRequest) ───────
interface BomRequest { materialId: string; quantity: number; unit?: string; notes?: string }
interface MappingRequest { customerId: string; customerPartNumber?: string; customerDescription?: string; approvedPrice?: number; currency?: string }
interface RevisionRequest { revision: string; drawingRevision?: string; changeSummary?: string }
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'CAD', 'AUD'];
const text = (v: string) => (v.trim() ? v.trim() : undefined);
const num = (v: number | string | null | undefined) => Number(v ?? 0) || 0;

/** Suggests the next single-letter revision (A → B); falls back to blank. */
function nextRevision(current: string): string {
  return /^[A-Y]$/.test(current) ? String.fromCharCode(current.charCodeAt(0) + 1) : '';
}
/** Parses an optional non-negative price: a number, null when blank, or the string 'invalid'. */
function parsePrice(v: string): number | null | 'invalid' {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 'invalid';
}

export default function ProductDetail() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const writable = can(user?.permissions, 'products:write');
  const currency = user?.organization?.currency ?? 'INR';
  const q = useQuery({ queryKey: ['products', id], queryFn: () => api.get<ProductDetailView>(`/products/${id}`) });
  const materials = useQuery({ queryKey: ['products', 'materials', 'options'], queryFn: () => api.get<Material[]>('/products/materials', { page: 1, pageSize: 200 }) });
  const customers = useQuery({ queryKey: ['customers', 'options'], queryFn: () => api.get<Customer[]>('/customers', { page: 1, pageSize: 100 }) });

  const [editing, setEditing] = useState(false);
  const [addingBom, setAddingBom] = useState(false);
  const [bomForm, setBomForm] = useState({ materialId: '', quantity: '1', unit: 'KG', notes: '' });
  const [bomErrors, setBomErrors] = useState<Record<string, string>>({});
  const [doomedBom, setDoomedBom] = useState<BomView | null>(null);
  const [revModal, setRevModal] = useState(false);
  const [revForm, setRevForm] = useState({ revision: '', drawingRevision: '', changeSummary: '' });
  const [revErrors, setRevErrors] = useState<Record<string, string>>({});
  const [mapModal, setMapModal] = useState(false);
  const [mapForm, setMapForm] = useState({ customerId: '', customerPartNumber: '', customerDescription: '', approvedPrice: '', currency });
  const [mapErrors, setMapErrors] = useState<Record<string, string>>({});
  const [doomedMap, setDoomedMap] = useState<ProductCustomerMapping | null>(null);

  const update = useAction((body: ProductRequest) => api.put<Product>(`/products/${id}`, body), { success: 'Product updated', invalidate: ['products'] });
  const addBom = useAction((body: BomRequest) => api.post<BomView>(`/products/${id}/bom`, body), { success: 'Material added to the bill of materials', invalidate: ['products'] });
  const removeBom = useAction((bomId: string) => api.del(`/products/${id}/bom/${bomId}`), { success: 'Material removed from the bill of materials', invalidate: ['products'] });
  const addRevision = useAction((body: RevisionRequest) => api.post<ProductRevision>(`/products/${id}/revisions`, body), { success: (r) => `Revision ${r.revision} recorded`, invalidate: ['products'] });
  const addMapping = useAction((body: MappingRequest) => api.post<ProductCustomerMapping>(`/products/${id}/customer-mappings`, body), { success: 'Customer part mapping added', invalidate: ['products'] });
  const removeMapping = useAction((mapId: string) => api.del(`/products/${id}/customer-mappings/${mapId}`), { success: 'Customer part mapping removed', invalidate: ['products'] });

  if (q.error) {
    return (
      <div>
        <PageHeader title="Product" />
        <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
        <Link to="/products" className="mt-4 inline-block text-[12.5px] font-medium text-brand-300 hover:text-brand-200">Back to products</Link>
      </div>
    );
  }
  const d = q.data?.data;
  if (!d) return <div><PageHeader title="Product" /><LoadingBlock label="Loading product…" /></div>;
  const p = d.product;
  const materialList = materials.data?.data ?? [];
  const findMaterial = (mid?: string | null) => (mid ? materialList.find((m) => m.id === mid) : undefined);
  const customerName = (cid: string) => customers.data?.data.find((c) => c.id === cid)?.name ?? 'Customer no longer exists';
  const baseMaterial = findMaterial(p.materialId);
  const costItems = COST_COMPONENTS.map(([k, label]) => ({ key: k, label, value: num(p[k]) }));
  const unitCost = productUnitCost(p);

  const submitBom = () => {
    const errs: Record<string, string> = {};
    const quantity = Number(bomForm.quantity);
    if (!bomForm.materialId) errs.materialId = 'Choose a material.';
    if (bomForm.quantity.trim() === '' || !Number.isFinite(quantity) || quantity < 0) errs.quantity = 'Enter a quantity of zero or more.';
    setBomErrors(errs);
    if (Object.keys(errs).length) return;
    void addBom.run({ materialId: bomForm.materialId, quantity, unit: bomForm.unit || undefined, notes: text(bomForm.notes) }).then((r) => {
      if (r) { setAddingBom(false); setBomForm({ materialId: '', quantity: '1', unit: 'KG', notes: '' }); }
    });
  };
  const submitRevision = () => {
    const errs: Record<string, string> = {};
    if (!revForm.revision.trim()) errs.revision = 'Revision label is required.';
    setRevErrors(errs);
    if (!Object.keys(errs).length) void addRevision.run({ revision: revForm.revision.trim(), drawingRevision: text(revForm.drawingRevision), changeSummary: text(revForm.changeSummary) }).then((r) => { if (r) setRevModal(false); });
  };
  const submitMapping = () => {
    const errs: Record<string, string> = {};
    const price = parsePrice(mapForm.approvedPrice);
    if (!mapForm.customerId) errs.customerId = 'Choose a customer.';
    if (price === 'invalid') errs.approvedPrice = 'Enter a price of zero or more, or leave blank.';
    setMapErrors(errs);
    if (Object.keys(errs).length) return;
    void addMapping.run({ customerId: mapForm.customerId, customerPartNumber: text(mapForm.customerPartNumber), customerDescription: text(mapForm.customerDescription), approvedPrice: typeof price === 'number' ? price : undefined, currency: mapForm.currency }).then((r) => { if (r) setMapModal(false); });
  };

  return (
    <div>
      <PageHeader
        title={p.name}
        breadcrumb={<Crumb><Link to="/products" className="transition hover:text-slate-200">Products</Link></Crumb>}
        subtitle={`${p.code} · ${p.category ?? 'Uncategorised'} · per ${p.unit}`}
        meta={(
          <>
            <StatusBadge status={p.status} />
            <Badge className="bg-white/[0.04] text-slate-300 ring-white/10">Revision {p.revision}</Badge>
            {p.drawingNumber && <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">Drawing {p.drawingNumber}{p.drawingRevision ? ` · ${p.drawingRevision}` : ''}</Badge>}
          </>
        )}
        actions={writable && <Button onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />Edit product</Button>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title="Standard cost per unit" subtitle="Cost components maintained on the product master" flush>
            <div className="px-2 pt-2">
              <BarList items={costItems.map((c) => ({ key: c.key, label: c.label, value: c.value, tone: COLORS.brand }))} format={(v) => fmtMoney(v, currency)} />
            </div>
            <div className="mt-2 space-y-1.5 border-t border-white/[0.06] px-6 py-4 text-[13px]">
              <div className="flex items-center justify-between text-slate-400"><span>Overhead applied</span><span className="tabular">{fmtPct(p.overheadPct)}</span></div>
              <div className="flex items-center justify-between"><span className="font-medium text-slate-100">Standard unit cost</span><span className="tabular text-[16.5px] font-semibold text-slate-50">{fmtMoney(unitCost, currency)}</span></div>
              <p className="pt-1 text-[11.5px] leading-relaxed text-slate-500">Components plus overhead. New quotation lines for this product start from this cost.</p>
            </div>
          </SectionCard>

          <SectionCard title="Technical data" subtitle="Drawing, specification and order limits shared with quotations">
            {p.description && <p className="mb-4 max-w-3xl text-[13px] leading-relaxed text-slate-300">{p.description}</p>}
            <KeyValue columns={3} items={[
              { label: 'Drawing number', value: p.drawingNumber ?? '—' },
              { label: 'Drawing revision', value: p.drawingRevision ?? '—' },
              { label: 'Product revision', value: p.revision },
              { label: 'Base material', value: baseMaterial ? `${baseMaterial.name}${baseMaterial.grade ? ` · ${baseMaterial.grade}` : ''}` : '—' },
              { label: 'Specification', value: p.specification ?? '—' },
              { label: 'Tolerances', value: p.tolerances ?? '—' },
              { label: 'Finish', value: p.finish ?? '—' },
              { label: 'Unit of measure', value: p.unit },
              { label: 'Minimum order quantity', value: fmtNum(p.minOrderQty, 4) },
            ]} />
          </SectionCard>

          <SectionCard title="Revision history" subtitle="Every drawing or product revision recorded on this master" actions={writable && <Button size="sm" variant="secondary" onClick={() => { setRevForm({ revision: nextRevision(p.revision), drawingRevision: p.drawingRevision ?? '', changeSummary: '' }); setRevErrors({}); setRevModal(true); }}><Plus className="h-3.5 w-3.5" />Record revision</Button>}>
            <ol className="divide-y divide-white/[0.04]">
              {d.revisions.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-2.5">
                  <div className="flex w-32 shrink-0 items-center gap-2">
                    <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">Rev {r.revision}</Badge>
                    {r.drawingRevision && <span className="font-mono text-[11.5px] text-slate-500">dwg {r.drawingRevision}</span>}
                  </div>
                  <p className="min-w-0 flex-1 text-[13px] text-slate-200">{r.changeSummary ?? '—'}</p>
                  <span className="text-[11.5px] text-slate-500">{fmtDateTime(r.createdAt)}</span>
                </li>
              ))}
              {!d.revisions.length && <li className="py-6 text-center text-[12.5px] text-slate-500">No revisions recorded yet.</li>}
            </ol>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard
            title="Bill of materials"
            subtitle="Materials consumed per unit"
            actions={writable && <Button size="sm" variant="secondary" onClick={() => { setAddingBom((v) => !v); setBomErrors({}); }}><Plus className="h-3.5 w-3.5" />Add material</Button>}
          >
            {addingBom && (
              <div className="mb-4 space-y-3 border border-white/[0.08] bg-white/[0.02] p-3">
                <Field label="Material" required error={bomErrors.materialId}>
                  <Select value={bomForm.materialId} onChange={(e) => { const m = findMaterial(e.target.value); setBomForm((f) => ({ ...f, materialId: e.target.value, unit: m?.unit ?? f.unit })); }}>
                    <option value="">Choose a material…</option>
                    {materialList.map((m) => <option key={m.id} value={m.id}>{m.code} · {m.name}{m.grade ? ` (${m.grade})` : ''}</option>)}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Quantity per unit" required error={bomErrors.quantity}><Input type="number" min={0} step="any" value={bomForm.quantity} onChange={(e) => setBomForm((f) => ({ ...f, quantity: e.target.value }))} className="tabular" /></Field>
                  <Field label="Unit"><Input value={bomForm.unit} onChange={(e) => setBomForm((f) => ({ ...f, unit: e.target.value }))} /></Field>
                </div>
                <Field label="Notes"><Input value={bomForm.notes} onChange={(e) => setBomForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional" /></Field>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setAddingBom(false)}>Cancel</Button>
                  <Button size="sm" onClick={submitBom} loading={addBom.loading}>Add to BOM</Button>
                </div>
              </div>
            )}
            <ul className="divide-y divide-white/[0.04]">
              {d.bom.map((b) => {
                const m = findMaterial(b.materialId);
                const extended = m?.standardCost != null ? num(b.quantity) * num(m.standardCost) : null;
                return (
                  <li key={b.id} className="flex items-start gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-slate-200">{b.materialName ?? b.materialCode ?? 'Material removed'}</p>
                      <p className="truncate font-mono text-[11.5px] text-slate-500">{[b.materialCode, b.notes].filter(Boolean).join(' · ') || '—'}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="tabular text-[13px] font-semibold text-slate-100">{fmtNum(b.quantity, 4)} {b.unit}</p>
                      <p className="tabular text-[11.5px] text-slate-500">{extended == null ? 'no standard cost' : fmtMoney(extended, currency)}</p>
                    </div>
                    {writable && <Button size="sm" variant="ghost" aria-label={`Remove ${b.materialName ?? 'material'}`} onClick={() => setDoomedBom(b)}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </li>
                );
              })}
              {!d.bom.length && <li className="py-6 text-center text-[12.5px] text-slate-500">No materials added yet.</li>}
            </ul>
            {d.bom.length > 0 && <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">Extended cost = quantity × material standard cost. The product's own standard cost is maintained separately and is not re-priced from this list.</p>}
          </SectionCard>

          <SectionCard
            title="Customer part mappings"
            subtitle="How customers reference this product on their orders"
            actions={writable && <Button size="sm" variant="secondary" onClick={() => { setMapForm({ customerId: '', customerPartNumber: '', customerDescription: '', approvedPrice: '', currency }); setMapErrors({}); setMapModal(true); }}><Plus className="h-3.5 w-3.5" />Add mapping</Button>}
          >
            <ul className="divide-y divide-white/[0.04]">
              {d.customerMappings.map((m) => (
                <li key={m.id} className="flex items-start gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <Link to={`/customers/${m.customerId}`} className="block truncate text-[13px] font-medium text-slate-200 transition hover:text-brand-300">{customerName(m.customerId)}</Link>
                    <p className="truncate font-mono text-[12px] text-slate-300">{m.customerPartNumber ?? '—'}</p>
                    <p className="truncate text-[11.5px] text-slate-500">{m.customerDescription ?? ''}</p>
                  </div>
                  <span className="shrink-0 tabular text-[13px] font-semibold text-slate-100">{m.approvedPrice == null ? '—' : fmtMoney(m.approvedPrice, m.currency)}</span>
                  {writable && <Button size="sm" variant="ghost" aria-label={`Remove mapping for ${customerName(m.customerId)}`} onClick={() => setDoomedMap(m)}><Trash2 className="h-3.5 w-3.5" /></Button>}
                </li>
              ))}
              {!d.customerMappings.length && <li className="py-6 text-center text-[12.5px] text-slate-500">No customer part numbers mapped.</li>}
            </ul>
          </SectionCard>
        </div>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={`Edit ${p.code}`}
        description={p.name}
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="submit" form="product-edit-form" loading={update.loading}>Save changes</Button>
          </>
        )}
      >
        <ProductForm formId="product-edit-form" initial={p} materials={materialList} currency={currency} onSubmit={(body) => { void update.run(body).then((r) => { if (r) setEditing(false); }); }} />
      </Modal>

      <Modal
        open={revModal}
        onClose={() => setRevModal(false)}
        title="Record revision"
        description={`${p.code} · current revision ${p.revision}`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setRevModal(false)}>Cancel</Button>
            <Button type="submit" form="revision-form" loading={addRevision.loading}>Record revision</Button>
          </>
        )}
      >
        <form id="revision-form" onSubmit={(e) => { e.preventDefault(); submitRevision(); }} noValidate className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="New revision" required error={revErrors.revision}><Input value={revForm.revision} onChange={(e) => setRevForm((f) => ({ ...f, revision: e.target.value }))} className="font-mono uppercase" maxLength={12} autoFocus /></Field>
            <Field label="Drawing revision"><Input value={revForm.drawingRevision} onChange={(e) => setRevForm((f) => ({ ...f, drawingRevision: e.target.value }))} className="font-mono" placeholder="V2" /></Field>
          </div>
          <Field label="Change summary" hint="What changed on the drawing or process"><Textarea value={revForm.changeSummary} onChange={(e) => setRevForm((f) => ({ ...f, changeSummary: e.target.value }))} /></Field>
          <p className="text-[11.5px] text-slate-500">Recording a revision updates the product's current revision and drawing revision. A drawing change also creates an entry when the product is edited.</p>
        </form>
      </Modal>

      <Modal
        open={mapModal}
        onClose={() => setMapModal(false)}
        title="Add customer part mapping"
        description={p.name}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setMapModal(false)}>Cancel</Button>
            <Button type="submit" form="mapping-form" loading={addMapping.loading}>Add mapping</Button>
          </>
        )}
      >
        <form id="mapping-form" onSubmit={(e) => { e.preventDefault(); submitMapping(); }} noValidate className="space-y-3">
          <Field label="Customer" required error={mapErrors.customerId}>
            <Select value={mapForm.customerId} onChange={(e) => setMapForm((f) => ({ ...f, customerId: e.target.value }))}>
              <option value="">Choose a customer…</option>
              {(customers.data?.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
            </Select>
          </Field>
          <Field label="Customer part number" hint="The code this customer uses for the product on orders"><Input value={mapForm.customerPartNumber} onChange={(e) => setMapForm((f) => ({ ...f, customerPartNumber: e.target.value }))} className="font-mono" /></Field>
          <Field label="Customer description"><Input value={mapForm.customerDescription} onChange={(e) => setMapForm((f) => ({ ...f, customerDescription: e.target.value }))} /></Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Approved price" error={mapErrors.approvedPrice}><Input type="number" min={0} step="any" value={mapForm.approvedPrice} onChange={(e) => setMapForm((f) => ({ ...f, approvedPrice: e.target.value }))} className="tabular" placeholder="Optional" /></Field>
            <Field label="Currency"><Select value={mapForm.currency} onChange={(e) => setMapForm((f) => ({ ...f, currency: e.target.value }))}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(doomedBom)}
        title="Remove material"
        message={doomedBom ? `Remove ${doomedBom.materialName ?? doomedBom.materialCode ?? 'this material'} from the bill of materials of ${p.code}?` : ''}
        confirmLabel="Remove material"
        loading={removeBom.loading}
        onCancel={() => setDoomedBom(null)}
        onConfirm={async () => { if (doomedBom && await removeBom.run(doomedBom.id) !== undefined) setDoomedBom(null); }}
      />
      <ConfirmDialog
        open={Boolean(doomedMap)}
        title="Remove customer part mapping"
        message={doomedMap ? `Remove the part number ${doomedMap.customerPartNumber ?? ''} mapped for ${customerName(doomedMap.customerId)}? Order verification will no longer match this customer's part number to ${p.code}.` : ''}
        confirmLabel="Remove mapping"
        loading={removeMapping.loading}
        onCancel={() => setDoomedMap(null)}
        onConfirm={async () => { if (doomedMap && await removeMapping.run(doomedMap.id) !== undefined) setDoomedMap(null); }}
      />
    </div>
  );
}
