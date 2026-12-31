import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth, can } from '../../stores/auth';
import { Button, ConfirmDialog, Field, Input, Modal, PageHeader, Select, Textarea } from '../../components/ui';
import { DataTable, FilterBar, SearchInput, type Column } from '../../components/DataTable';
import { fmtMoney, fmtNum } from '../../lib/format';

// ─── Response / request shapes (ProductController — materials live under /products/materials) ──
export interface Material {
  id: string; code: string; name: string; grade?: string; specification?: string; unit: string; standardCost?: number | null; densityKgM3?: number | null; notes?: string;
}
export interface MaterialRequest {
  name: string; code?: string; grade?: string; specification?: string; unit?: string; standardCost?: number; densityKgM3?: number; notes?: string;
}
interface Form { name: string; code: string; grade: string; specification: string; unit: string; standardCost: string; densityKgM3: string; notes: string }
const UNITS = ['KG', 'M', 'SQM', 'L', 'PCS', 'TON'];
const text = (v: string) => (v.trim() ? v.trim() : undefined);

function toForm(m: Partial<Material> | null | undefined): Form {
  return {
    name: m?.name ?? '', code: m?.code ?? '', grade: m?.grade ?? '', specification: m?.specification ?? '', unit: m?.unit ?? 'KG',
    standardCost: m?.standardCost != null ? String(m.standardCost) : '', densityKgM3: m?.densityKgM3 != null ? String(m.densityKgM3) : '', notes: m?.notes ?? '',
  };
}

function MaterialForm({ formId, initial, currency, onSubmit }: { formId: string; initial?: Partial<Material> | null; currency: string; onSubmit: (r: MaterialRequest) => void }) {
  const [f, setF] = useState<Form>(() => toForm(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = 'Material name is required.';
    if (f.standardCost.trim() && (!Number.isFinite(Number(f.standardCost)) || Number(f.standardCost) < 0)) errs.standardCost = 'Enter a cost of zero or more.';
    if (f.densityKgM3.trim() && (!Number.isFinite(Number(f.densityKgM3)) || Number(f.densityKgM3) < 0)) errs.densityKgM3 = 'Enter a density of zero or more.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit({
      name: f.name.trim(), code: text(f.code), grade: text(f.grade), specification: text(f.specification), unit: f.unit,
      standardCost: f.standardCost.trim() === '' ? undefined : Number(f.standardCost), densityKgM3: f.densityKgM3.trim() === '' ? undefined : Number(f.densityKgM3), notes: text(f.notes),
    });
  };
  const units = [...new Set([...UNITS, f.unit])];
  return (
    <form id={formId} onSubmit={submit} noValidate className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Material name" required error={errors.name}><Input value={f.name} onChange={set('name')} autoFocus placeholder="EN19" /></Field>
      <Field label="Code" hint="Leave blank to auto-generate"><Input value={f.code} onChange={set('code')} className="font-mono uppercase" placeholder="MAT-…" /></Field>
      <Field label="Grade"><Input value={f.grade} onChange={set('grade')} placeholder="EN19, SS304, Al 6061" /></Field>
      <Field label="Unit of measure"><Select value={f.unit} onChange={set('unit')}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
      <Field label="Standard cost" error={errors.standardCost} hint={`Per unit, in ${currency}`}>
        <Input type="number" min={0} step="any" value={f.standardCost} onChange={set('standardCost')} className="tabular" placeholder="0" />
      </Field>
      <Field label="Density" error={errors.densityKgM3} hint="Optional — kg per m³">
        <Input type="number" min={0} step="any" value={f.densityKgM3} onChange={set('densityKgM3')} className="tabular" placeholder="7850" />
      </Field>
      <Field label="Specification"><Textarea value={f.specification} onChange={set('specification')} className="min-h-[64px]" /></Field>
      <Field label="Notes"><Textarea value={f.notes} onChange={set('notes')} className="min-h-[64px]" /></Field>
    </form>
  );
}

/** Stops row-level buttons from also triggering the row click / row keyboard navigation. */
function RowActions({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{children}</span>;
}

export default function MaterialsList() {
  const { user } = useAuth();
  const writable = can(user?.permissions, 'products:write');
  const currency = user?.organization?.currency ?? 'INR';
  const list = useList<Material>('/products/materials');
  const [editor, setEditor] = useState<{ open: boolean; material?: Material }>({ open: false });
  const [doomed, setDoomed] = useState<Material | null>(null);

  const create = useAction((body: MaterialRequest) => api.post<Material>('/products/materials', body), { success: (m) => `Material ${m.code} created`, invalidate: ['products'] });
  const update = useAction((vars: { id: string; body: MaterialRequest }) => api.put<Material>(`/products/materials/${vars.id}`, vars.body), { success: 'Material updated', invalidate: ['products'] });
  const remove = useAction((id: string) => api.del(`/products/materials/${id}`), { success: 'Material deleted', invalidate: ['products'] });

  const columns: Array<Column<Material>> = [
    { key: 'code', header: 'Code', render: (m) => <span className="font-mono text-[12.5px] text-slate-200">{m.code}</span> },
    { key: 'name', header: 'Material', render: (m) => <span className="font-medium text-slate-100">{m.name}</span> },
    { key: 'grade', header: 'Grade', render: (m) => m.grade ?? '—' },
    { key: 'specification', header: 'Specification', className: 'max-w-[300px]', render: (m) => <span className="block truncate text-slate-400">{m.specification ?? '—'}</span> },
    { key: 'unit', header: 'Unit' },
    { key: 'standardCost', header: 'Standard cost', align: 'right', render: (m) => <span className="tabular font-semibold text-slate-100">{m.standardCost == null ? '—' : `${fmtMoney(m.standardCost, currency)} / ${m.unit}`}</span> },
    { key: 'densityKgM3', header: 'Density', align: 'right', render: (m) => (m.densityKgM3 == null ? '—' : <span className="tabular">{fmtNum(m.densityKgM3, 1)} kg/m³</span>) },
    ...(writable ? [{
      key: 'actions', header: '', className: 'text-right',
      render: (m: Material) => (
        <RowActions>
          <Button size="sm" variant="ghost" onClick={() => setEditor({ open: true, material: m })}><Pencil className="h-3.5 w-3.5" />Edit</Button>
          <Button size="sm" variant="ghost" className="text-rose-300 hover:text-rose-200" onClick={() => setDoomed(m)}>Delete</Button>
        </RowActions>
      ),
    }] : []),
  ];

  return (
    <div>
      <PageHeader
        title="Materials"
        subtitle="Raw materials and bought-in stock consumed by your products. Standard costs feed bill-of-material and product costing."
        actions={writable && <Button onClick={() => setEditor({ open: true })}><Plus className="h-4 w-4" />New material</Button>}
      />
      <FilterBar>
        <SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search by name or code…" className="w-full sm:w-80" />
      </FilterBar>
      <DataTable<Material>
        columns={columns}
        rows={list.rows}
        meta={list.meta}
        loading={list.loading}
        error={list.error}
        onPage={list.setPage}
        onRowClick={writable ? (m) => setEditor({ open: true, material: m }) : undefined}
        emptyTitle="No materials found"
        emptyDescription={list.q ? `No material matches “${list.q}”.` : 'Add the raw materials your products consume so bills of materials and costs can be built.'}
        emptyAction={!list.q && writable ? <Button onClick={() => setEditor({ open: true })}><Plus className="h-4 w-4" />New material</Button> : undefined}
      />

      <Modal
        open={editor.open}
        onClose={() => setEditor({ open: false })}
        title={editor.material ? `Edit ${editor.material.code}` : 'New material'}
        description={editor.material?.name}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setEditor({ open: false })}>Cancel</Button>
            <Button type="submit" form="material-form" loading={create.loading || update.loading}>{editor.material ? 'Save changes' : 'Create material'}</Button>
          </>
        )}
      >
        <MaterialForm
          formId="material-form" initial={editor.material} currency={currency}
          onSubmit={async (body) => {
            const saved = editor.material ? await update.run({ id: editor.material.id, body }) : await create.run(body);
            if (saved) setEditor({ open: false });
          }}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(doomed)}
        title="Delete material"
        message={doomed ? `Delete ${doomed.code} · ${doomed.name}? Remove it from any bill of materials first if it is still in use.` : ''}
        confirmLabel="Delete material"
        loading={remove.loading}
        onCancel={() => setDoomed(null)}
        onConfirm={async () => { if (doomed && await remove.run(doomed.id) !== undefined) setDoomed(null); }}
      />
    </div>
  );
}
