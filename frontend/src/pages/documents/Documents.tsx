import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, FileUp, Loader2, UploadCloud, X } from 'lucide-react';
import { api, errorMessage } from '../../api/client';
import { useList } from '../../hooks/useList';

import { can, useAuth } from '../../stores/auth';
import { Badge, Button, Field, Input, PageHeader, Select, StatusBadge } from '../../components/ui';
import { DataTable, FilterBar, SearchInput, type Column } from '../../components/DataTable';
import { fmtDateTime, humanize, statusClass } from '../../lib/format';

interface DocumentRow {
  id: string; createdAt: string; name: string; originalFilename: string; category?: string | null; contentType?: string | null;
  sizeBytes: number; currentVersion: number; customerId?: string | null; purchaseOrderId?: string | null; status: string; pageCount?: number | null; duplicate?: boolean;
}
interface Uploaded { document: DocumentRow; job: { id: string; status: string; mode?: string | null }; duplicate: boolean }
interface AiStatus { configured: string; active: string; model?: string | null; fixtureMode: boolean; confidenceThreshold?: number }
interface Customer { id: string; name: string; code?: string }

const ALLOWED_EXT = ['pdf', 'csv', 'xlsx', 'xls', 'docx', 'jpg', 'jpeg', 'png', 'eml', 'txt'];
const MAX_MB = 25;
const STATUSES = ['UPLOADED', 'PROCESSING', 'PROCESSED', 'DUPLICATE', 'FAILED'];
/** Categories the backend accepts when uploading and later editing a document (DocumentService.CATEGORIES). */
const UPLOAD_CATEGORIES = ['QUOTATION', 'PURCHASE_ORDER', 'REVISED_PURCHASE_ORDER', 'CUSTOMER_AMENDMENT', 'ENGINEERING_DRAWING', 'INVOICE', 'RFQ', 'BOM', 'COMMERCIAL_AGREEMENT', 'DELIVERY_INSTRUCTION', 'CREDIT_NOTE', 'INSPECTION_REQUIREMENT'];
/** Filter list: the categories above plus free-form ones used by imports. */
const FILTER_CATEGORIES = [...UPLOAD_CATEGORIES, 'EMAIL', 'OTHER'];
const POLL_MS = 2500;

const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);
const extOf = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '');
/** Freshly uploaded files sit in UPLOADED for a moment before the extraction job flips them to PROCESSING — keep polling those too. */
const isPending = (d: DocumentRow) => d.status === 'PROCESSING' || (d.status === 'UPLOADED' && Date.now() - Date.parse(d.createdAt) < 5 * 60_000);

export default function Documents() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canWrite = can(user?.permissions, 'documents:write');
  const [params, setParams] = useSearchParams();
  const uploadOpen = params.get('upload') === '1';
  const [category, setCategory] = useState('');
  const [lastUploadId, setLastUploadId] = useState<string | null>(null);

  const list = useList<DocumentRow>('/documents', { category: category || undefined });
  const customers = useQuery({ queryKey: ['/customers', 'lookup'], queryFn: () => api.get<Customer[]>('/customers', { pageSize: 100 }) });
  const ai = useQuery({ queryKey: ['/documents', 'ai-status'], queryFn: () => api.get<AiStatus>('/documents/ai/status') });

  // Poll while anything is still being extracted (useList has no refetchInterval option, so drive it from here).
  const polling = useMemo(() => Boolean(list.rows?.some(isPending)), [list.rows]);
  useEffect(() => {
    if (!polling) return;
    const t = window.setInterval(() => void list.refetch(), POLL_MS);
    return () => window.clearInterval(t);
  }, [polling, list.refetch]);

  const setUploadOpen = (open: boolean) => {
    const next = new URLSearchParams(params);
    if (open) next.set('upload', '1'); else next.delete('upload');
    setParams(next, { replace: true });
  };

  const customerName = (id?: string | null) => customers.data?.data.find((c) => c.id === id)?.name;
  const liveStatus = (id: string) => list.rows?.find((d) => d.id === id)?.status;

  const columns: Array<Column<DocumentRow>> = [
    { key: 'name', header: 'Document', render: (d) => (
      <div className="min-w-0">
        <p className="max-w-[360px] truncate text-[13.5px] font-medium text-slate-100">{d.name}</p>
        <p className="max-w-[360px] truncate text-[11.5px] text-slate-500">
          {d.originalFilename}{d.currentVersion > 1 ? ` · v${d.currentVersion}` : ''}{customerName(d.customerId) ? ` · ${customerName(d.customerId)}` : ''}
        </p>
      </div>
    ) },
    { key: 'category', header: 'Category', render: (d) => (d.category ? <Badge className={statusClass(d.category)}>{humanize(d.category)}</Badge> : <span className="text-[12px] text-slate-500">Uncategorised</span>) },
    { key: 'status', header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
    { key: 'pageCount', header: 'Pages', align: 'right', render: (d) => <span className="tabular text-slate-300">{d.pageCount ?? '—'}</span> },
    { key: 'sizeBytes', header: 'Size', align: 'right', render: (d) => <span className="tabular text-slate-300">{fmtBytes(d.sizeBytes)}</span> },
    { key: 'createdAt', header: 'Uploaded', render: (d) => <span className="text-slate-400">{fmtDateTime(d.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Document Intelligence"
        subtitle="Upload customer documents — RevCheck extracts the order, quotation, invoice or amendment details with the source text behind every field."
        actions={canWrite ? <Button onClick={() => setUploadOpen(true)}><FileUp className="h-4 w-4" /> Upload document</Button> : undefined}
      />

      {ai.data?.data.fixtureMode && (
        <div className="alert-info mb-4 flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-relaxed">
            Deterministic extraction mode — documents are parsed by the built-in rule-based parser (provider <span className="font-mono">{ai.data.data.active}</span>), not an AI model.
            Results are reproducible, use no model tokens and are labelled as such on every document.
          </p>
        </div>
      )}

      {uploadOpen && (canWrite ? (
        <UploadPanel
          customers={customers.data?.data ?? []}
          onClose={() => setUploadOpen(false)}
          onUploaded={(u) => setLastUploadId(u.document.id)}
          liveStatus={liveStatus}
          initialId={lastUploadId}
        />
      ) : (
        <p className="alert-warning mb-4">You have read-only access to documents. Ask an owner or administrator to upload files.</p>
      ))}

      <FilterBar>
        <SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search documents…" className="min-w-[220px] flex-1 sm:max-w-xs" />
        <Select value={list.status} onChange={(e) => { list.setStatus(e.target.value); list.setPage(1); }} className="w-auto min-w-[150px]" aria-label="Status">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </Select>
        <Select value={category} onChange={(e) => { setCategory(e.target.value); list.setPage(1); }} className="w-auto min-w-[190px]" aria-label="Category">
          <option value="">All categories</option>
          {FILTER_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
        </Select>
        {polling && <span className="inline-flex items-center gap-2 text-[12px] text-sky-300" role="status"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Extracting — refreshing automatically</span>}
      </FilterBar>

      <DataTable
        columns={columns}
        rows={list.rows}
        meta={list.meta}
        loading={list.loading}
        error={list.error}
        onPage={list.setPage}
        onRowClick={(d) => navigate(`/documents/${d.id}`)}
        rowClassName={(d) => (d.status === 'PROCESSING' ? 'bg-sky-500/[0.04]' : '')}
        emptyTitle={list.q || category || list.status ? 'No documents match these filters' : 'No documents yet'}
        emptyDescription={list.q || category || list.status ? 'Try a different search or clear the filters.' : 'Upload a purchase order, quotation, invoice or amendment to extract its details.'}
        emptyAction={!list.q && !category && !list.status && canWrite ? <Button onClick={() => setUploadOpen(true)}><FileUp className="h-4 w-4" /> Upload a document</Button> : undefined}
      />
    </div>
  );
}

// ─── Upload panel (drag-and-drop + picker) ──────────────────────────────────

function UploadPanel({ customers, onClose, onUploaded, liveStatus, initialId }: {
  customers: Customer[]; onClose: () => void; onUploaded: (u: Uploaded) => void; liveStatus: (id: string) => string | undefined; initialId: string | null;
}) {
  type Entry = { file: File; result?: Uploaded; problem?: string; sending?: boolean };
  const [queue,setQueue] = useState<Entry[]>([]);
  const [busy,setBusy] = useState(false);
  const mounted = useRef(false);
  const running = useRef(false);
  const client = useQueryClient();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const pending = queue.filter(entry => !entry.result);
  const file = queue.length === 1 ? pending[0]?.file : undefined;
  const batch = queue.length > 1;
  const [category, setCategory] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [name, setName] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<Uploaded | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const accept = (files: FileList | null) => {
    if (running.current || !files?.length) return;
    const chosen = Array.from(files);
    if (inputRef.current) inputRef.current.value = '';
    setError(null);
    setQueue([]);
    setLast(null);
    if (chosen.length > 20) { setError('Choose up to 20 documents at once.'); return; }
    const seen = new Set<string>();
    for (const f of chosen) {
      if (!ALLOWED_EXT.includes(extOf(f.name))) { setError('Unsupported file type for ' + f.name); return; }
      if (!f.size || f.size > MAX_MB * 1024 * 1024) { setError(f.name + ' must be non-empty and at most ' + MAX_MB + ' MB.'); return; }
      const key = JSON.stringify([f.name, f.size, f.lastModified]);
      if (seen.has(key)) { setError('Repeated file selection. Check ' + f.name + ' and select again.'); return; }
      seen.add(key);
    }
    setQueue(chosen.map(file=>({file})));
    if (chosen.length > 1) setName('');
  };

  const submit = async () => {
    if (!pending.length || running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    const owner = useAuth.getState().user;
    let failed = 0;
    const update = (file: File, patch: Partial<Entry>) =>
      setQueue(items=>items.map(item=>item.file === file ? {...item,...patch} : item));
    try {
      for (const entry of pending) {
        const user = useAuth.getState().user;
        if (!mounted.current || user?.id !== owner?.id || user?.organizationId !== owner?.organizationId) break;
        update(entry.file,{sending:true,problem:undefined});
        try {
          const {data} = await api.upload<Uploaded>('/documents', entry.file, {
            category: batch ? '' : category, customerId, name: batch ? '' : name,
          });
          if (!mounted.current) break;
          update(entry.file,{result:data,sending:false});
          onUploaded(data);
          if (!batch) { setLast(data); setName(''); }
        } catch (e) {
          if (!mounted.current) break;
          failed++;
          update(entry.file,{problem:errorMessage(e),sending:false});
          if (!batch) setError(errorMessage(e));
        }
      }
      if (batch && failed && mounted.current) setError('Check failed files against the document list before retrying. Successful uploads will be skipped.');
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
      void client.invalidateQueries({queryKey:['/documents']});
    }
  };

  // The list keeps polling after an upload, so surface the live document status rather than the one-shot job status.
  const status = last ? liveStatus(last.document.id) ?? last.document.status : null;
  const docId = last?.document.id ?? initialId;

  return (
    <div className="card pop mb-4">
      <div className="flex items-start justify-between gap-4 px-6 pt-5">
        <div>
          <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Upload documents</h3>
          <p className="mt-0.5 text-[12px] text-slate-500">Choose up to 20 files for one customer. RevCheck checks each file for duplicates before extraction.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} disabled={busy} aria-label="Close upload panel"><X className="h-4 w-4" /></Button>
      </div>
      <div className="grid grid-cols-1 gap-5 px-6 pb-6 pt-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <div
            role="button"
            tabIndex={0}
            aria-label="Choose documents to upload"
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); accept(e.dataTransfer.files); }}
            className={`flex cursor-pointer flex-col items-center justify-center border border-dashed px-6 py-8 text-center transition ${
              dragging ? 'border-brand-500 bg-brand-500/[0.08]' : 'border-white/[0.14] bg-white/[0.02] hover:border-white/[0.3] hover:bg-white/[0.04]'
            }`}
          >
            <UploadCloud className="h-6 w-6 text-slate-500" />
            <p className="mt-3 text-[13.5px] font-semibold text-slate-200">{batch ? queue.length + ' documents selected' : file ? file.name : 'Drop documents here or choose files'}</p>
            <p className="mt-1 text-[12px] text-slate-500">{file ? `${fmtBytes(file.size)} · click to choose a different file` : `PDF, XLSX, XLS, CSV, DOCX, TXT or EML, JPG, PNG — up to ${MAX_MB} MB each`}</p>
            <input
              ref={inputRef}
              type="file" multiple disabled={busy}
              className="hidden"
              accept={ALLOWED_EXT.map((e) => `.${e}`).join(',')}
              onChange={(e) => accept(e.target.files)}
            />
          </div>
          {batch && <div className="mt-3">
            <p role="status" className="text-sm text-slate-300">{queue.length-pending.length} of {queue.length} uploaded · Check extraction in Documents</p>
            <ul className="mt-2 max-h-64 divide-y divide-white/10 overflow-y-auto text-[13px]">
              {queue.map(({file,result,problem,sending},i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 break-all">{file.name}</span>
                {result ? <Link className="text-brand-300 underline" to={'/documents/'+result.document.id}>{result.duplicate ? 'Duplicate' : 'Uploaded'}</Link>
                  : <span className={problem ? 'text-rose-300' : 'text-slate-400'}>{problem || (sending ? 'Uploading…' : 'Ready')}</span>}
              </li>)}
            </ul>
          </div>}
          {error && <p className="mt-2 text-[12.5px] font-medium text-rose-400" role="alert">{error}</p>}

          {last && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border border-white/[0.08] bg-white/[0.02] px-4 py-3" aria-live="polite">
              <StatusBadge status={status ?? undefined} />
              <div className="min-w-0 flex-1 text-[12.5px] text-slate-300">
                <span className="font-medium text-slate-100">{last.document.name}</span>
                {status === 'PROCESSING' && ' — extracting fields now. The list below updates automatically.'}
                {status === 'UPLOADED' && ' — queued for extraction. The list below updates automatically.'}
                {status === 'PROCESSED' && ' — extraction complete. Review the extracted fields before using them.'}
                {status === 'FAILED' && ' — extraction failed. Open the document to see the error and reprocess it.'}
                {status === 'DUPLICATE' && ' — flagged as a duplicate of an existing document.'}
              </div>
              {docId && <Link to={`/documents/${docId}`} className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-300 hover:text-brand-200">Open document <ArrowRight className="h-3 w-3" /></Link>}
            </div>
          )}
        </div>

        <div className="space-y-3">
          {batch && <p className="text-sm text-slate-300">Each file keeps its name and uses automatic category detection. The selected customer applies to all files. Keep this page open while uploading.</p>}
          {!batch && <Field label="Category" hint="Guides which details the extractor looks for.">
            <Select disabled={busy} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Detect from document</option>
              {UPLOAD_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
            </Select>
          </Field>}
          <Field label="Customer" hint="Optional — links the document so it can be turned into an order.">
            <Select disabled={busy || (batch && pending.length !== queue.length)} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">No customer</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          {!batch && <Field label="Display name" hint="Optional — defaults to the file name.">
            <Input disabled={busy} value={name} onChange={(e) => setName(e.target.value)} placeholder={file?.name ?? 'e.g. Acme PO-1042 revised'} maxLength={120} />
          </Field>}
          <div className="flex flex-wrap gap-2 pt-1">
            <Button loading={busy} disabled={!pending.length || busy} onClick={() => void submit()}><FileUp className="h-4 w-4" /> {busy ? 'Uploading…' : batch ? !pending.length ? 'Uploaded' : queue.some(item=>item.problem) ? 'Retry failed files' : 'Upload batch' : 'Upload & extract'}</Button>
            <Button variant="secondary" disabled={busy} onClick={onClose}>Close</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
