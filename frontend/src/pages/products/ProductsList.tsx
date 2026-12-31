import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Boxes, Download, Pencil, Plus, Upload } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth, can } from '../../stores/auth';
import { Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, Select, StatusBadge, Textarea } from '../../components/ui';
import { DataTable, FilterBar, SearchInput, type Column } from '../../components/DataTable';
import { fmtMoney } from '../../lib/format';
import type { Material } from './MaterialsList';

// ─── Response / request shapes (ProductController) ────────────────────────
export interface Product {
  id: string; createdAt: string; code: string; name: string; description?: string; category?: string; unit: string; materialId?: string | null;
  standardCost: number; labourCost: number; machineCost: number; toolingCost: number; packagingCost: number; subcontractCost: number; overheadPct: number;
  drawingNumber?: string; drawingRevision?: string; revision: string; specification?: string; tolerances?: string; finish?: string; minOrderQty: number; status: string;
}
export interface ProductRequest {
  name: string; code?: string; description?: string; category?: string; unit?: string; materialId?: string;
  standardCost?: number; labourCost?: number; machineCost?: number; toolingCost?: number; packagingCost?: number; subcontractCost?: number; overheadPct?: number;
  drawingNumber?: string; drawingRevision?: string; specification?: string; tolerances?: string; finish?: string; minOrderQty?: number; status?: string;
}
export interface ImportResult { created: number; updated: number; errors: string[] }
interface Form {
  name: string; code: string; description: string; category: string; unit: string; materialId: string;
  standardCost: string; labourCost: string; machineCost: string; toolingCost: string; packagingCost: string; subcontractCost: string; overheadPct: string;
  drawingNumber: string; drawingRevision: string; specification: string; tolerances: string; finish: string; minOrderQty: string; status: string;
}
type NumericKey = 'standardCost' | 'labourCost' | 'machineCost' | 'toolingCost' | 'packagingCost' | 'subcontractCost' | 'overheadPct' | 'minOrderQty';
type CostFields = Pick<Product, 'standardCost' | 'labourCost' | 'machineCost' | 'toolingCost' | 'packagingCost' | 'subcontractCost' | 'overheadPct'>;

const UNITS = ['PCS', 'KG', 'M', 'SQM', 'L', 'SET', 'BOX', 'HR'];
export const COST_COMPONENTS: Array<[keyof CostFields, string]> = [
  ['standardCost', 'Material / standard cost'], ['labourCost', 'Labour'], ['machineCost', 'Machine'], ['toolingCost', 'Tooling'], ['subcontractCost', 'Subcontract'], ['packagingCost', 'Packaging'],
];
const NUMERIC_FIELDS: Array<[NumericKey, string]> = [
  ...COST_COMPONENTS, ['overheadPct', 'Overhead'], ['minOrderQty', 'Minimum order quantity'],
];
const num = (v: number | string | null | undefined) => Number(v ?? 0) || 0;
const text = (v: string) => (v.trim() ? v.trim() : undefined);

/** Mirrors QuotationService.productUnitCost — the cost quotation lines inherit by default. */
export function productUnitCost(p: CostFields): number {
  return (num(p.standardCost) + num(p.labourCost) + num(p.machineCost) + num(p.toolingCost) + num(p.subcontractCost) + num(p.packagingCost)) * (1 + num(p.overheadPct) / 100);
}

function toForm(p: Partial<Product> | null | undefined): Form {
  return {
    name: p?.name ?? '', code: p?.code ?? '', description: p?.description ?? '', category: p?.category ?? '', unit: p?.unit ?? 'PCS', materialId: p?.materialId ?? '',
    standardCost: p?.standardCost != null ? String(p.standardCost) : '0', labourCost: p?.labourCost != null ? String(p.labourCost) : '0',
    machineCost: p?.machineCost != null ? String(p.machineCost) : '0', toolingCost: p?.toolingCost != null ? String(p.toolingCost) : '0',
    packagingCost: p?.packagingCost != null ? String(p.packagingCost) : '0', subcontractCost: p?.subcontractCost != null ? String(p.subcontractCost) : '0',
    overheadPct: p?.overheadPct != null ? String(p.overheadPct) : '0', drawingNumber: p?.drawingNumber ?? '', drawingRevision: p?.drawingRevision ?? '',
    specification: p?.specification ?? '', tolerances: p?.tolerances ?? '', finish: p?.finish ?? '',
    minOrderQty: p?.minOrderQty != null ? String(p.minOrderQty) : '1', status: p?.status ?? 'ACTIVE',
  };
}

function FormSection({ title, children, className = 'sm:grid-cols-2 lg:grid-cols-3' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div>
      <p className="section-label mb-2.5">{title}</p>
      <div className={`grid grid-cols-1 gap-3 ${className}`}>{children}</div>
    </div>
  );
}

/** Create/edit form shared by the products list (modal) and the product detail page. */
export function ProductForm({ formId, initial, materials, currency, onSubmit }: {
  formId: string; initial?: Partial<Product> | null; materials: Material[]; currency: string; onSubmit: (body: ProductRequest) => void;
}) {
  const [f, setF] = useState<Form>(() => toForm(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const numberField = (k: NumericKey, label: string, hint?: string) => (
    <Field key={k} label={label} error={errors[k]} hint={hint}><Input type="number" min={0} step="any" value={f[k]} onChange={set(k)} className="tabular" placeholder="0" /></Field>
  );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = 'Product name is required.';
    for (const [k, label] of NUMERIC_FIELDS) {
      if (f[k].trim() !== '' && (!Number.isFinite(Number(f[k])) || Number(f[k]) < 0)) errs[k] = `${label} must be zero or more.`;
    }
    if (Number(f.overheadPct) > 1000) errs.overheadPct = 'Overhead is a percentage — check the value.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const n = (k: NumericKey) => (f[k].trim() === '' ? 0 : Number(f[k]));
    onSubmit({
      name: f.name.trim(), code: text(f.code), description: text(f.description), category: text(f.category), unit: f.unit, materialId: f.materialId || undefined,
      standardCost: n('standardCost'), labourCost: n('labourCost'), machineCost: n('machineCost'), toolingCost: n('toolingCost'), packagingCost: n('packagingCost'),
      subcontractCost: n('subcontractCost'), overheadPct: n('overheadPct'), drawingNumber: text(f.drawingNumber), drawingRevision: text(f.drawingRevision),
      specification: text(f.specification), tolerances: text(f.tolerances), finish: text(f.finish), minOrderQty: n('minOrderQty'), status: f.status,
    });
  };
  const units = [...new Set([...UNITS, f.unit].filter(Boolean))];
  const unitCost = productUnitCost({ standardCost: Number(f.standardCost), labourCost: Number(f.labourCost), machineCost: Number(f.machineCost), toolingCost: Number(f.toolingCost), packagingCost: Number(f.packagingCost), subcontractCost: Number(f.subcontractCost), overheadPct: Number(f.overheadPct) });
  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-5">
      <FormSection title="Identity">
        <Field label="Product name" required error={errors.name}><Input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Code" hint="Leave blank to auto-generate"><Input value={f.code} onChange={set('code')} className="font-mono uppercase" placeholder="PRD-…" /></Field>
        <Field label="Category"><Input value={f.category} onChange={set('category')} placeholder="Machined components" /></Field>
        <Field label="Unit of measure"><Select value={f.unit} onChange={set('unit')}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
        <Field label="Base material" hint="Raw material consumed per unit — finer breaks belong in the bill of materials">
          <Select value={f.materialId} onChange={set('materialId')}>
            <option value="">No material linked</option>
            {materials.map((m) => <option key={m.id} value={m.id}>{m.code} · {m.name}{m.grade ? ` (${m.grade})` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Status"><Select value={f.status} onChange={set('status')}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></Select></Field>
        <div className="sm:col-span-2 lg:col-span-3"><Field label="Description"><Textarea value={f.description} onChange={set('description')} className="min-h-[64px]" /></Field></div>
      </FormSection>
      <FormSection title="Standard cost per unit">
        {COST_COMPONENTS.map(([k, label]) => numberField(k, label, k === 'standardCost' ? `Shown in ${currency}` : undefined))}
        {numberField('overheadPct', 'Overhead %', 'Applied on top of the cost components')}
        <div className="flex items-end sm:col-span-2 lg:col-span-3">
          <div className="flex w-full items-center justify-between border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <div>
              <p className="section-label">Standard unit cost</p>
              <p className="mt-0.5 text-[11.5px] text-slate-500">Components plus overhead — the default unit cost on new quotation lines.</p>
            </div>
            <p className="tabular text-[18px] font-semibold text-slate-50">{fmtMoney(unitCost, currency)}</p>
          </div>
        </div>
      </FormSection>
      <FormSection title="Technical data" className="lg:grid-cols-4">
        <Field label="Drawing number"><Input value={f.drawingNumber} onChange={set('drawingNumber')} className="font-mono" placeholder="DRG-0107" /></Field>
        <Field label="Drawing revision"><Input value={f.drawingRevision} onChange={set('drawingRevision')} className="font-mono" placeholder="V1" /></Field>
        <Field label="Finish"><Input value={f.finish} onChange={set('finish')} placeholder="Anodised" /></Field>
        {numberField('minOrderQty', 'Minimum order quantity')}
        <div className="sm:col-span-1 lg:col-span-2"><Field label="Specification"><Textarea value={f.specification} onChange={set('specification')} className="min-h-[64px]" placeholder="Material: EN19" /></Field></div>
        <div className="sm:col-span-1 lg:col-span-2"><Field label="Tolerances"><Textarea value={f.tolerances} onChange={set('tolerances')} className="min-h-[64px]" placeholder="±0.05 mm on critical dimensions" /></Field></div>
      </FormSection>
    </form>
  );
}

/** Stops row-level buttons from also triggering the row click / row keyboard navigation. */
function RowActions({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{children}</span>;
}

export default function ProductsList() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const writable = can(user?.permissions, 'products:write');
  const currency = user?.organization?.currency ?? 'INR';
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsNew = searchParams.get('new') === '1';
  const list = useList<Product>('/products');
  const [editor, setEditor] = useState<{ open: boolean; product?: Product }>(() => ({ open: wantsNew }));
  const [doomed, setDoomed] = useState<Product | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importHelp, setImportHelp] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // "/products?new=1" (top-bar New menu) opens the create modal, even when the page is already mounted.
  useEffect(() => { if (wantsNew) setEditor({ open: true }); }, [wantsNew]);
  const closeEditor = () => { setEditor({ open: false }); if (wantsNew) setSearchParams({}, { replace: true }); };

  const materials = useQuery({ queryKey: ['products', 'materials', 'options'], queryFn: () => api.get<Material[]>('/products/materials', { page: 1, pageSize: 200 }), enabled: editor.open });
  const create = useAction((body: ProductRequest) => api.post<Product>('/products', body), { success: (p) => `Product ${p.code} created`, invalidate: ['products'] });
  const update = useAction((vars: { id: string; body: ProductRequest }) => api.put<Product>(`/products/${vars.id}`, vars.body), { success: 'Product updated', invalidate: ['products'] });
  const remove = useAction((id: string) => api.del(`/products/${id}`), { success: 'Product deleted', invalidate: ['products'] });
  const importCsv = useAction((file: File) => api.upload<ImportResult>('/products/import', file), {
    success: (r) => `Import finished: ${r.created} created, ${r.updated} updated${r.errors.length ? `, ${r.errors.length} row(s) skipped` : ''}`,
    invalidate: ['products'],
  });
  const exportCsv = useAction<undefined, boolean>(async () => { await api.download('/products/export.csv', 'products.csv'); return { data: true }; }, { success: 'products.csv downloaded' });

  const columns: Array<Column<Product>> = [
    { key: 'code', header: 'Code', sortable: true, render: (p) => <span className="font-mono text-[12.5px] text-slate-200">{p.code}</span> },
    { key: 'name', header: 'Product', sortable: true, className: 'min-w-[220px] max-w-[340px]', render: (p) => (
      <div className="min-w-0"><p className="truncate font-medium text-slate-100">{p.name}</p><p className="truncate text-[11.5px] text-slate-500">{p.category ?? 'Uncategorised'} · per {p.unit}</p></div>
    ) },
    { key: 'standardCost', header: 'Material cost', sortable: true, align: 'right', render: (p) => <span className="tabular">{fmtMoney(p.standardCost, currency)}</span> },
    { key: 'drawingNumber', header: 'Drawing', sortable: true, render: (p) => (p.drawingNumber ? <span className="font-mono text-[12.5px] text-slate-300">{p.drawingNumber}{p.drawingRevision ? ` · ${p.drawingRevision}` : ''}</span> : '—') },
    { key: 'revision', header: 'Revision', sortable: true, render: (p) => <Badge className="bg-white/[0.04] text-slate-300 ring-white/10">Rev {p.revision}</Badge> },
    { key: 'status', header: 'Status', sortable: true, render: (p) => <StatusBadge status={p.status} /> },
    ...(writable ? [{
      key: 'actions', header: '', className: 'text-right',
      render: (p: Product) => (
        <RowActions>
          <Button size="sm" variant="ghost" onClick={() => setEditor({ open: true, product: p })}><Pencil className="h-3.5 w-3.5" />Edit</Button>
          <Button size="sm" variant="ghost" className="text-rose-300 hover:text-rose-200" onClick={() => setDoomed(p)}>Delete</Button>
        </RowActions>
      ),
    }] : []),
  ];

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Manufactured products with their standard cost, drawing data and bill of materials. Raw materials live on the materials page."
        actions={(
          <>
            <Button variant="secondary" onClick={() => void exportCsv.run(undefined)} loading={exportCsv.loading}><Download className="h-4 w-4" />Export CSV</Button>
            {writable && (
              <>
                <Button variant="secondary" onClick={() => setImportHelp(true)} loading={importCsv.loading}><Upload className="h-4 w-4" />Import CSV</Button>
                <Button onClick={() => setEditor({ open: true })}><Plus className="h-4 w-4" />New product</Button>
              </>
            )}
          </>
        )}
      />
      <FilterBar>
        <SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search by code, name or description…" className="w-full sm:w-80" />
        <button onClick={() => navigate('/materials')} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-400 transition hover:text-slate-100"><Boxes className="h-3.5 w-3.5" />Manage materials</button>
      </FilterBar>
      <DataTable<Product>
        columns={columns}
        rows={list.rows}
        meta={list.meta}
        loading={list.loading}
        error={list.error}
        sort={list.sort}
        onSort={(by, dir) => { list.setPage(1); list.onSort(by, dir); }}
        onPage={list.setPage}
        onRowClick={(p) => navigate(`/products/${p.id}`)}
        emptyTitle="No products found"
        emptyDescription={list.q ? `No product matches “${list.q}”.` : 'Create a product or import a CSV to start building your product master.'}
        emptyAction={!list.q && writable ? <Button onClick={() => setEditor({ open: true })}><Plus className="h-4 w-4" />New product</Button> : undefined}
      />
      <input
        ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="Import products CSV"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) { setImportHelp(false); void importCsv.run(file).then((r) => { if (r) setImportResult(r); }); } }}
      />

      <Modal
        open={importHelp}
        onClose={() => setImportHelp(false)}
        title="Import products from CSV"
        description="Rows are matched by code — an existing code is updated, otherwise a product is created."
        footer={<Button onClick={() => fileRef.current?.click()}>Choose a CSV file</Button>}
      >
        <p className="text-[13px] leading-relaxed text-slate-300">The file needs a <span className="font-mono text-slate-100">name</span> column. These columns are optional:</p>
        <ul className="mt-2 grid grid-cols-1 gap-1.5 font-mono text-[12px] text-slate-300 sm:grid-cols-2">
          {['code', 'category', 'unit', 'standard_cost', 'labour_cost', 'machine_cost', 'drawing_number', 'drawing_revision', 'material_grade'].map((c) => <li key={c} className="border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5">{c}</li>)}
        </ul>
        <p className="mt-3 text-[12px] text-slate-500">The CSV export uses the same columns, so an exported file can be edited and imported back.</p>
      </Modal>

      <Modal
        open={editor.open}
        onClose={closeEditor}
        title={editor.product ? `Edit ${editor.product.code}` : 'New product'}
        description={editor.product?.name ?? 'Costs are per unit and feed the default unit cost on quotation lines.'}
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={closeEditor}>Cancel</Button>
            <Button type="submit" form="product-form" loading={create.loading || update.loading}>{editor.product ? 'Save changes' : 'Create product'}</Button>
          </>
        )}
      >
        <ProductForm
          formId="product-form" initial={editor.product} materials={materials.data?.data ?? []} currency={currency}
          onSubmit={async (body) => {
            const saved = editor.product ? await update.run({ id: editor.product.id, body }) : await create.run(body);
            if (saved) { closeEditor(); if (!editor.product) navigate(`/products/${saved.id}`); }
          }}
        />
      </Modal>

      <Modal open={Boolean(importResult)} onClose={() => setImportResult(null)} title="CSV import finished" footer={<Button onClick={() => setImportResult(null)}>Done</Button>}>
        {importResult && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {([['Created', importResult.created, 'text-emerald-300'], ['Updated', importResult.updated, 'text-sky-300']] as Array<[string, number, string]>).map(([label, value, tone]) => (
                <div key={label} className="border border-white/[0.08] bg-white/[0.02] px-4 py-3">
                  <p className="section-label">{label}</p>
                  <p className={`tabular mt-1 text-[20px] font-semibold ${tone}`}>{value}</p>
                </div>
              ))}
            </div>
            {importResult.errors.length > 0 && (
              <div className="mt-4">
                <p className="section-label mb-2">Rows not imported ({importResult.errors.length})</p>
                <ul className="max-h-60 space-y-1 overflow-y-auto font-mono text-[12px] text-rose-300">
                  {importResult.errors.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
            )}
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(doomed)}
        title="Delete product"
        message={doomed ? `Delete ${doomed.code} · ${doomed.name}? Its bill of materials is removed as well. Quotation and order lines that reference it keep their saved descriptions and prices.` : ''}
        confirmLabel="Delete product"
        loading={remove.loading}
        onCancel={() => setDoomed(null)}
        onConfirm={async () => { if (doomed && await remove.run(doomed.id) !== undefined) setDoomed(null); }}
      />
    </div>
  );
}
