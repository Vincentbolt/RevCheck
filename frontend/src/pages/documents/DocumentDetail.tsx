import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bot, Check, Cpu, Download, FileUp, Pencil, RefreshCw, ShoppingCart, Trash2, X } from 'lucide-react';
import { api } from '../../api/client';
import { useAction } from '../../hooks/useAction';
import { can, useAuth } from '../../stores/auth';
import {
  Badge, Button, ConfirmDialog, Crumb, EmptyState, ErrorState, Field, HelpTip, Input, KeyValue, LoadingBlock, Modal, PageHeader, ProgressBar, SectionCard, Select, StatusBadge,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtDateTime, fmtPct, humanize } from '../../lib/format';

interface DocumentRow {
  id: string; createdAt: string; updatedAt?: string; name: string; originalFilename: string; category?: string | null; contentType?: string | null; sizeBytes: number;
  currentVersion: number; customerId?: string | null; purchaseOrderId?: string | null; quotationId?: string | null; status: string; pageCount?: number | null;
  notes?: string | null; sha256?: string | null;
}
interface ExtractionJob {
  id: string; sourceVersion?: number; createdAt: string; mode: string; provider?: string | null; model?: string | null; promptVersion?: string | null; status: string; attempt: number;
  confidence?: number | string | null; tokensIn: number; tokensOut: number; costUsd: number | string; durationMs?: number | null; errorMessage?: string | null;
  startedAt?: string | null; finishedAt?: string | null;
}
interface ExtractedField { id: string; fieldName: string; fieldValue?: string | null; confidence: number | string; pageNumber?: number | null; sourceText?: string | null; corrected?: boolean }
interface DocumentView { document: DocumentRow; jobs: ExtractionJob[]; fields: ExtractedField[]; previewUrl?: string | null }
interface ExtractionView {
  jobId: string; mode: string; provider?: string | null; model?: string | null; status: string; confidence?: number | string | null; errorMessage?: string | null;
  extracted?: Record<string, unknown> | null; fields: ExtractedField[]; textContent?: string | null;
}
interface Customer { id: string; name: string }
interface PurchaseOrder { id: string; number: string }
interface AiStatus { fixtureMode: boolean; active: string; model?: string | null }

const ALLOWED_EXT = ['pdf', 'csv', 'xlsx', 'xls', 'docx', 'jpg', 'jpeg', 'png', 'eml', 'txt'];
const MAX_MB = 25;
const CATEGORIES = ['QUOTATION', 'PURCHASE_ORDER', 'REVISED_PURCHASE_ORDER', 'CUSTOMER_AMENDMENT', 'ENGINEERING_DRAWING', 'INVOICE', 'RFQ', 'BOM', 'COMMERCIAL_AGREEMENT', 'DELIVERY_INSTRUCTION', 'CREDIT_NOTE', 'INSPECTION_REQUIREMENT'];
const POLL_MS = 2500;

const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);
const fieldLabel = (s?: string | null) => (!s ? '—' : s.replace(/\[(\d+)\]/g, ' $1 · ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\w/, (c) => c.toUpperCase()));
const jobActive = (status?: string | null) => status === 'PENDING' || status === 'RUNNING';
const needsPolling = (v?: DocumentView) => Boolean(v && (v.document.status === 'PROCESSING' || v.jobs.some((j) => jobActive(j.status))));

export default function DocumentDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canWrite = can(user?.permissions, 'documents:write');

  const view = useQuery({
    queryKey: ['/documents', id, 'view'], queryFn: () => api.get<DocumentView>(`/documents/${id}`), enabled: Boolean(id),
    refetchInterval: (q) => (needsPolling(q.state.data?.data) ? POLL_MS : false),
  });
  const jobs = view.data?.data.jobs ?? [];
  const latestJob = jobs[0];
  const extraction = useQuery({
    queryKey: ['/documents', id, 'extraction'], queryFn: () => api.get<ExtractionView>(`/documents/${id}/extraction`), enabled: jobs.length > 0,
    refetchInterval: (q) => (jobActive(q.state.data?.data.status) ? POLL_MS : false),
  });
  const ai = useQuery({ queryKey: ['/documents', 'ai-status'], queryFn: () => api.get<AiStatus>('/documents/ai/status') });
  const customers = useQuery({ queryKey: ['/customers', 'lookup'], queryFn: () => api.get<Customer[]>('/customers', { pageSize: 100 }) });
  const orders = useQuery({ queryKey: ['/orders', 'lookup'], queryFn: () => api.get<PurchaseOrder[]>('/orders', { pageSize: 100 }) });

  const doc = view.data?.data.document;
  const ex = extraction.data?.data;
  const contentType = doc?.contentType ?? '';
  const isPdf = contentType.includes('pdf');
  const isImage = contentType.startsWith('image/');

  // Source preview: PDFs/images come from /content as a blob (object URL works inside <iframe>/<img> without a auth header);
  // everything else shows the extracted plain text from /text. The default follows the file type once it is known.
  const [previewChoice, setPreviewChoice] = useState<'source' | 'text' | null>(null);
  useEffect(() => { setPreviewChoice(null); }, [id]);
  const preview = previewChoice ?? (isPdf || isImage ? 'source' : 'text');
  const setPreview = (p: 'source' | 'text') => setPreviewChoice(p);
  const showSource = preview === 'source' && (isPdf || isImage);
  const content = useQuery({ queryKey: ['/documents', id, 'content'], queryFn: () => api.blob(`/documents/${id}/content`), enabled: showSource });
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!content.data) { setBlobUrl(null); return; }
    const url = URL.createObjectURL(content.data);
    setBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [content.data]);
  const text = useQuery({ queryKey: ['/documents', id, 'text'], queryFn: async () => (await api.blob(`/documents/${id}/text`)).text(), enabled: !showSource });
  const textContent = text.data ?? ex?.textContent ?? (latestJob as { textContent?: string } | undefined)?.textContent ?? '';

  const mode = ex?.mode ?? latestJob?.mode ?? '';
  const provider = ex?.provider ?? latestJob?.provider ?? '';
  const model = ex?.model ?? latestJob?.model ?? '';
  const deterministic = mode === 'FIXTURE' || provider === 'HEURISTIC';
  const jobStatus = ex?.status ?? latestJob?.status;
  const confidence = ex?.confidence ?? latestJob?.confidence ?? null;
  const fields = useMemo(() => ex?.fields ?? view.data?.data.fields ?? [], [ex?.fields, view.data?.data.fields]);

  // ── Actions ──────────────────────────────────────────────────────────────
  const invalidateDoc = { invalidate: ['/documents'] };
  const reprocess = useAction(() => api.post<ExtractionJob>(`/documents/${id}/reprocess`), { success: (j) => `Reprocessing started (job ${humanize(j.mode)}) — the page refreshes automatically`, ...invalidateDoc });
  const rename = useAction(
    (v: { name: string; category: string }) => api.patch<DocumentRow>(`/documents/${id}`, { name: v.name, category: v.category, customerId: editCustomer || undefined, purchaseOrderId: doc?.purchaseOrderId ?? undefined, quotationId: doc?.quotationId ?? undefined }),
    { success: 'Document updated', ...invalidateDoc },
  );
  const addVersion = useAction((f: File) => api.upload<DocumentRow>(`/documents/${id}/versions`, f), { success: 'New version stored — extraction restarted', ...invalidateDoc });
  const createPo = useAction(
    (customerId: string) => api.post<PurchaseOrder>(`/orders/from-document/${id}`, { customerId, reviewed, jobId: ex?.jobId, number: ex?.extracted?.documentNumber }),
    { success: (po) => `Purchase order ${po.number} created from this document`, invalidate: ['/orders', '/documents'] },
  );
  const remove = useAction(() => api.del<null>(`/documents/${id}`), { success: 'Document deleted', invalidate: ['/documents'] });
  const correct = useAction(
    (v: { fieldId: string; value: string }) => api.put<ExtractedField>(`/documents/fields/${v.fieldId}`, { value: v.value }),
    { success: 'Field corrected — the extraction now carries your value', ...invalidateDoc },
  );

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameName, setRenameName] = useState('');
  const [renameCategory, setRenameCategory] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [versionOpen, setVersionOpen] = useState(false);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionError, setVersionError] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [editCustomer, setEditCustomer] = useState("");
  const [poOpen, setPoOpen] = useState(false);
  const [poCustomer, setPoCustomer] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const customerName = customers.data?.data.find((c) => c.id === doc?.customerId)?.name;
  const linkedOrder = orders.data?.data.find((o) => o.id === doc?.purchaseOrderId);

  const openRename = () => { setEditCustomer(doc?.customerId ?? ''); setRenameName(doc?.name ?? ''); setRenameCategory(doc?.category ?? ''); setRenameError(null); setRenameOpen(true); };
  const submitRename = async () => {
    if (!renameName.trim()) { setRenameError('Give the document a name.'); return; }
    const r = await rename.run({ name: renameName.trim(), category: renameCategory });
    if (r) setRenameOpen(false);
  };
  const pickVersion = (f: File | undefined | null) => {
    setVersionError(null);
    if (!f) return;
    const ext = f.name.includes('.') ? f.name.slice(f.name.lastIndexOf('.') + 1).toLowerCase() : '';
    if (!ALLOWED_EXT.includes(ext)) { setVersionError(`Unsupported file type .${ext}.`); return; }
    if (f.size > MAX_MB * 1024 * 1024) { setVersionError(`File is larger than the ${MAX_MB} MB limit.`); return; }
    setVersionFile(f);
  };
  const submitVersion = async () => { if (versionFile) { const r = await addVersion.run(versionFile); if (r) { setVersionOpen(false); setVersionFile(null); } } };
  const openPo = () => { setReviewed(false); setPoCustomer(doc?.customerId ?? ''); setPoOpen(true); };
  const submitPo = async () => {
    const po = await createPo.run(poCustomer);
    if (po) { setPoOpen(false); navigate(`/orders/${po.id}`); }
  };
  const startEdit = (f: ExtractedField) => { setEditing(f.id); setDraft(f.fieldValue ?? ''); setEditError(null); };
  const saveEdit = async () => {
    if (!editing) return;
    if (!draft.trim()) { setEditError('Enter a value.'); return; }
    const r = await correct.run({ fieldId: editing, value: draft.trim() });
    if (r) setEditing(null);
  };

  const modeBadge = deterministic ? (
    <Badge className="bg-white/[0.05] text-slate-300 ring-white/10"><Cpu className="h-3 w-3" /> Deterministic extraction — not AI</Badge>
  ) : mode === 'AI' ? (
    <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25"><Bot className="h-3 w-3" /> AI extraction{provider ? ` · ${provider}` : ''}{model ? ` · ${model}` : ''}</Badge>
  ) : mode ? (
    <Badge className="bg-white/[0.05] text-slate-300 ring-white/10">{humanize(mode)} extraction</Badge>
  ) : null;

  const confidenceTone = (c: number) => (c >= 0.85 ? 'success' : c >= 0.6 ? 'brand' : 'warning');

  const fieldColumns: Array<Column<ExtractedField>> = [
    { key: 'fieldName', header: 'Field', render: (f) => (
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-slate-200">{fieldLabel(f.fieldName)}</p>
        {f.sourceText && <p className="max-w-[280px] truncate text-[11px] text-slate-600" title={f.sourceText}>Source: {f.sourceText}</p>}
      </div>
    ) },
    { key: 'fieldValue', header: 'Value', render: (f) => (editing === f.id ? (
      <div className="flex flex-wrap items-center gap-2 py-1">
        <Input
          autoFocus value={draft} aria-label={`Correct ${fieldLabel(f.fieldName)}`}
          onChange={(e) => { setDraft(e.target.value); setEditError(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter') void saveEdit(); if (e.key === 'Escape') { setEditing(null); setEditError(null); } }}
          className="!w-64"
        />
        <Button size="sm" variant="success" loading={correct.loading} onClick={() => void saveEdit()}><Check className="h-3.5 w-3.5" /> Save</Button>
        <Button size="sm" variant="ghost" onClick={() => { setEditing(null); setEditError(null); }}><X className="h-3.5 w-3.5" /> Cancel</Button>
        {editError && <p className="w-full text-[11.5px] font-medium text-rose-400" role="alert">{editError}</p>}
      </div>
    ) : (
      <span className={`block max-w-[320px] truncate text-[13.5px] ${f.fieldValue ? 'text-slate-100' : 'text-slate-600'}`} title={f.fieldValue ?? ''}>{f.fieldValue || '—'}</span>
    )) },
    { key: 'confidence', header: 'Confidence', render: (f) => {
      const c = Number(f.confidence ?? 0);
      return <div className="w-40"><ProgressBar value={c * 100} tone={confidenceTone(c)} label={fmtPct(c * 100, 0)} /></div>;
    } },
    { key: 'corrected', header: 'Status', render: (f) => (f.corrected ? <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">Corrected</Badge> : <span className="text-[12px] text-slate-600">As extracted</span>) },
    { key: 'actions', header: '', render: (f) => (
      <Button size="sm" variant="ghost" disabled={!canWrite || (editing !== null && editing !== f.id)} onClick={() => startEdit(f)} aria-label={`Correct ${fieldLabel(f.fieldName)}`}>
        <Pencil className="h-3.5 w-3.5" /> Correct
      </Button>
    ) },
  ];

  const jobColumns: Array<Column<ExtractionJob>> = [
    { key: 'createdAt', header: 'Started', render: (j) => <span className="text-slate-400">{fmtDateTime(j.startedAt ?? j.createdAt)}</span> },
    { key: 'mode', header: 'Engine', render: (j) => (j.mode === 'FIXTURE' || j.provider === 'HEURISTIC'
      ? <Badge className="bg-white/[0.05] text-slate-300 ring-white/10"><Cpu className="h-3 w-3" /> Deterministic · {j.provider ?? 'HEURISTIC'}</Badge>
      : <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25"><Bot className="h-3 w-3" /> AI · {j.provider ?? 'model'}{j.model ? ` · ${j.model}` : ''}</Badge>) },
    { key: 'promptVersion', header: 'Prompt', render: (j) => <span className="font-mono text-[12px] text-slate-500">{j.promptVersion ?? '—'}</span> },
    { key: 'status', header: 'Status', render: (j) => <StatusBadge status={j.status} /> },
    { key: 'confidence', header: 'Confidence', render: (j) => <span className="tabular text-slate-300">{j.confidence !== null && j.confidence !== undefined ? fmtPct(Number(j.confidence) * 100, 0) : '—'}</span> },
    { key: 'tokensIn', header: 'Tokens in / out', align: 'right', render: (j) => <span className="tabular text-slate-300">{j.mode === 'FIXTURE' ? <span className="text-slate-600">— no model call</span> : `${j.tokensIn} / ${j.tokensOut}`}</span> },
    { key: 'durationMs', header: 'Duration', align: 'right', render: (j) => <span className="tabular text-slate-300">{j.durationMs != null ? `${(j.durationMs / 1000).toFixed(j.durationMs < 1000 ? 2 : 1)} s` : '—'}</span> },
    { key: 'costUsd', header: 'Cost', align: 'right', render: (j) => <span className="tabular text-slate-300">{Number(j.costUsd) > 0 ? `$${Number(j.costUsd).toFixed(4)}` : <span className="text-slate-600">{j.mode === 'FIXTURE' ? '— none' : '$0.00'}</span>}</span> },
    { key: 'errorMessage', header: 'Error', render: (j) => (j.errorMessage ? <span className="block max-w-[280px] truncate text-rose-300" title={j.errorMessage}>{j.errorMessage}</span> : <span className="text-slate-600">—</span>) },
  ];

  if (view.error) {
    return (
      <div>
        <PageHeader title="Document" breadcrumb={<Crumb><Link to="/documents" className="hover:text-slate-200">Documents</Link></Crumb>} />
        <ErrorState message={view.error.message} onRetry={() => void view.refetch()} />
        <Link to="/documents" className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-300 hover:text-brand-200">Back to documents</Link>
      </div>
    );
  }
  if (!doc) return <div><PageHeader title="Document" /><LoadingBlock label="Loading document" /></div>;

  const extractReady = jobStatus === 'SUCCEEDED';
  const detected = String(ex?.extracted?.category ?? '');
  const orderType = ['PURCHASE_ORDER','REVISED_PURCHASE_ORDER'].includes(detected);
  const conflict = !!detected && detected !== doc.category;
  const needsRun = latestJob?.sourceVersion !== doc.currentVersion;
  const sourceCustomer = String((ex?.extracted?.customer as {name?:string})?.name ?? '');
  const customerConflict = !!customerName && !!sourceCustomer && customerName.trim().toLowerCase() !== sourceCustomer.trim().toLowerCase();
  const canConvert = can(user?.permissions, 'orders:write') && extractReady && orderType && !conflict && !customerConflict && !needsRun && !doc.purchaseOrderId;

  return (
    <div>
      <PageHeader
        title={doc.name}
        breadcrumb={<Crumb><Link to="/documents" className="hover:text-slate-200">Documents</Link></Crumb>}
        subtitle={`${doc.originalFilename} · ${doc.category ? humanize(doc.category) : 'Uncategorised'} · uploaded ${fmtDateTime(doc.createdAt)}${customerName ? ` · ${customerName}` : ''}`}
        meta={<><StatusBadge status={doc.status} />{modeBadge}{doc.currentVersion > 1 && <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">Version {doc.currentVersion}</Badge>}</>}
        actions={canWrite ? (
          <>
            <Button variant="secondary" onClick={() => void reprocess.run(undefined)} loading={reprocess.loading}><RefreshCw className="h-4 w-4" /> Reprocess</Button>
            <Button variant="secondary" onClick={() => { setVersionFile(null); setVersionError(null); setVersionOpen(true); }}><FileUp className="h-4 w-4" /> Add version</Button>
            <Button variant="secondary" onClick={openRename}><Pencil className="h-4 w-4" /> Edit details</Button>
            {canConvert && <Button onClick={openPo}><ShoppingCart className="h-4 w-4" /> Review and create order</Button>}
            <Button variant="danger" onClick={() => setDeleteOpen(true)} aria-label="Delete document"><Trash2 className="h-4 w-4" /></Button>
          </>
        ) : undefined}
      />

      {extractReady && (conflict || customerConflict || needsRun) && <div role="alert" className="mb-4 border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-200">
        <strong>Review this document before using it</strong>
        {needsRun && <p>Reprocess this earlier upload to verify the current file version.</p>}
        {conflict && <p>Saved as {humanize(doc.category || 'unknown')}. The document reads {humanize(detected)}. Check the source and edit the category.</p>}
        {customerConflict && <p>Linked to {customerName}. The document names {sourceCustomer}. Check the customer link and extracted name.</p>}
      </div>}
      {ai.data?.data.fixtureMode && !deterministic && (
        <p className="alert-info mb-4">Extraction is running in fixture mode — new results come from the deterministic parser, not an AI model.</p>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* ── Source ─────────────────────────────────────────────────────── */}
        <SectionCard
          title="Source document"
          subtitle={`${fmtBytes(doc.sizeBytes)} · ${doc.contentType ?? 'unknown type'}${doc.pageCount ? ` · ${doc.pageCount} page${doc.pageCount === 1 ? '' : 's'}` : ''}`}
          actions={(
            <div className="flex items-center gap-2">
              {(isPdf || isImage) && (
                <div className="flex items-center border border-white/[0.08]">
                  {([['source', 'File'], ['text', 'Extracted text']] as Array<['source' | 'text', string]>).map(([k, l]) => (
                    <button key={k} onClick={() => setPreview(k)} className={`px-3 py-1.5 text-[12.5px] font-medium transition ${preview === k ? 'bg-white text-black' : 'text-slate-400 hover:text-white'}`}>{l}</button>
                  ))}
                </div>
              )}
              <Button size="sm" variant="secondary" onClick={() => void api.download(`/documents/${id}/content`, doc.originalFilename).catch(() => undefined)}><Download className="h-3.5 w-3.5" /> Download</Button>
            </div>
          )}
          flush
        >
          <div className="h-[560px] overflow-auto border-t border-white/[0.06] bg-black/40">
            {showSource && (content.error ? <ErrorState message="The file could not be loaded for preview." /> : !blobUrl ? <LoadingBlock label="Loading file" />
              : isPdf ? <iframe title={`Preview of ${doc.originalFilename}`} src={blobUrl} className="h-full w-full bg-white" />
              : <img src={blobUrl} alt={doc.originalFilename} className="mx-auto max-h-full p-4" />)}
            {!showSource && (text.error ? <ErrorState message="Extracted text could not be loaded." />
              : text.isPending && !textContent ? <LoadingBlock label="Loading extracted text" />
              : textContent ? <pre className="whitespace-pre-wrap break-words p-4 font-mono text-[12px] leading-relaxed text-slate-300">{textContent}</pre>
              : <EmptyState title="No extracted text yet" description={jobActive(jobStatus) ? 'Extraction is running — the text appears here as soon as it finishes.' : 'Run Reprocess to extract the text from this document.'} />)}
          </div>
          <div className="border-t border-white/[0.06] px-6 py-4">
            <KeyValue items={[
              { label: 'Status', value: <StatusBadge status={doc.status} /> },
              { label: 'Category', value: doc.category ? humanize(doc.category) : 'Uncategorised' },
              { label: 'Customer', value: customerName ?? (doc.customerId ? doc.customerId : 'Not linked') },
              { label: 'Purchase order', value: linkedOrder ? <Link to={`/orders/${linkedOrder.id}`} className="font-mono text-brand-300 hover:text-brand-200">{linkedOrder.number}</Link> : 'Not linked' },
              { label: 'Version', value: `${doc.currentVersion}` },
              { label: 'SHA-256', value: <span className="font-mono text-[11.5px] text-slate-400" title={doc.sha256 ?? undefined}>{doc.sha256 ? `${doc.sha256.slice(0, 16)}…` : '—'}</span> },
              { label: 'Uploaded', value: fmtDateTime(doc.createdAt) },
              { label: 'Last updated', value: fmtDateTime(view.data?.data.document.updatedAt) },
            ]} />
            {doc.notes && <p className="mt-3 text-[12.5px] text-slate-400">{doc.notes}</p>}
          </div>
        </SectionCard>

        {/* ── Extracted fields ───────────────────────────────────────────── */}
        <SectionCard
          title="Extracted fields"
          subtitle={deterministic ? 'Parsed by deterministic rules — review low-confidence values before use.' : 'Review low-confidence values before use.'}
          actions={modeBadge}
          flush
        >
          <div className="space-y-3 border-t border-white/[0.06] px-6 py-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex items-center gap-2 text-[12.5px] text-slate-400">{jobStatus ? <StatusBadge status={jobStatus} /> : <span className="text-slate-500">No extraction job</span>}<span>{ex?.jobId ?? latestJob?.id ? `job ${fmtDateTime(latestJob?.createdAt)}` : ''}</span></div>
              {confidence !== null && confidence !== undefined && (
                <div className="w-44"><ProgressBar value={Number(confidence) * 100} tone={confidenceTone(Number(confidence))} label={`Confidence ${fmtPct(Number(confidence) * 100, 0)}`} /></div>
              )}
            </div>
            {deterministic && (
              <HelpTip summary="What “deterministic extraction — not AI” means">
                <p className="text-[12px] leading-relaxed text-slate-400">
                  This document was processed by RevCheck's built-in rule-based parser (mode FIXTURE, provider {provider || 'HEURISTIC'}). Values come from deterministic text parsing rather than an AI model, so they are reproducible, consume no tokens and carry no model cost. Confidence reflects how strongly a rule matched the source text — it is not a model probability.
                </p>
              </HelpTip>
            )}
            {jobStatus === 'FAILED' && (
              <p className="alert-warning">{ex?.errorMessage ?? latestJob?.errorMessage ?? 'Extraction failed. Reprocess the document to try again.'}</p>
            )}
            {(jobActive(jobStatus) || doc.status === 'PROCESSING') && (
              <p className="flex items-center gap-2 text-[12.5px] text-sky-300" role="status"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Extraction in progress — fields appear here automatically.</p>
            )}
          </div>
          {fields.length ? (
            <DataTable columns={fieldColumns} rows={fields} dense />
          ) : (
            <EmptyState
              icon={<Cpu className="h-6 w-6" />}
              title={jobActive(jobStatus) ? 'Extracting fields…' : 'No extracted fields'}
              description={jobActive(jobStatus) ? 'The extraction job is running.' : extractReady ? 'The extraction succeeded but produced no structured fields. The extracted text may still be available in the source panel.' : 'Reprocess the document to extract its fields.'}
              action={canWrite && !jobActive(jobStatus) ? <Button variant="secondary" onClick={() => void reprocess.run(undefined)} loading={reprocess.loading}><RefreshCw className="h-4 w-4" /> Reprocess</Button> : undefined}
            />
          )}
        </SectionCard>
      </div>

      {/* ── Job history ─────────────────────────────────────────────────── */}
      <div className="mt-4">
        <SectionCard title="Extraction history" subtitle="Every extraction run for this document, newest first. Deterministic runs make no model call, so tokens and cost are not applicable." flush>
          {jobs.length ? <DataTable columns={jobColumns} rows={jobs} dense /> : <EmptyState title="No extraction runs yet" description="Upload a version or reprocess the document to extract its content." />}
        </SectionCard>
      </div>

      {/* ── Dialogs ─────────────────────────────────────────────────────── */}
      <Modal
        open={renameOpen} onClose={() => setRenameOpen(false)} title="Edit document details" size="sm"
        footer={<><Button variant="secondary" onClick={() => setRenameOpen(false)}>Cancel</Button><Button loading={rename.loading} onClick={() => void submitRename()}>Save changes</Button></>}
      >
        <div className="space-y-3">
          <Field label="Name" required error={renameError ?? undefined}>
            <Input value={renameName} onChange={(e) => { setRenameName(e.target.value); setRenameError(null); }} maxLength={120} />
          </Field>
          <Field label="Customer">
            <Select value={editCustomer} onChange={e => setEditCustomer(e.target.value)}>
              <option value="">Not linked</option>
              {(customers.data?.data ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              {editCustomer && !customers.data?.data.some(c => c.id === editCustomer) && <option value={editCustomer}>Current customer</option>}
            </Select>
          </Field>
          <Field label="Category">
            <Select value={renameCategory} onChange={(e) => setRenameCategory(e.target.value)}>
              {!renameCategory && <option value="">Uncategorised</option>}
              {CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
            </Select>
          </Field>
        </div>
      </Modal>

      <Modal
        open={versionOpen} onClose={() => setVersionOpen(false)} title="Add a new version" size="sm" description="The new file replaces the preview and is extracted again. Earlier versions stay in the extraction history."
        footer={<><Button variant="secondary" onClick={() => setVersionOpen(false)}>Cancel</Button><Button loading={addVersion.loading} disabled={!versionFile} onClick={() => void submitVersion()}><FileUp className="h-4 w-4" /> Upload version</Button></>}
      >
        <button
          type="button"
          onClick={() => document.getElementById('version-file')?.click()}
          className="flex w-full flex-col items-center justify-center border border-dashed border-white/[0.14] bg-white/[0.02] px-6 py-7 text-center transition hover:border-white/[0.3] hover:bg-white/[0.04]"
        >
          <FileUp className="h-5 w-5 text-slate-500" />
          <span className="mt-2 text-[13px] font-medium text-slate-200">{versionFile ? versionFile.name : 'Click to choose the revised file'}</span>
          <span className="mt-0.5 text-[12px] text-slate-500">{versionFile ? fmtBytes(versionFile.size) : `PDF, XLSX, XLS, CSV, DOCX, TXT or EML, JPG, PNG — up to ${MAX_MB} MB`}</span>
        </button>
        <input id="version-file" type="file" className="hidden" accept={ALLOWED_EXT.map((e) => `.${e}`).join(',')} onChange={(e) => pickVersion(e.target.files?.[0])} />
        {versionError && <p className="mt-2 text-[12.5px] font-medium text-rose-400" role="alert">{versionError}</p>}
      </Modal>

      <Modal
        open={poOpen} onClose={() => setPoOpen(false)} title="Create purchase order from document" size="sm"
        footer={<><Button variant="secondary" onClick={() => setPoOpen(false)}>Cancel</Button><Button loading={createPo.loading} disabled={!poCustomer || !reviewed || !canConvert} onClick={() => void submitPo()}><ShoppingCart className="h-4 w-4" /> Create order</Button></>}
      >
        <p className="text-[13px] leading-relaxed text-slate-400">
          {String(ex?.extracted?.documentNumber || 'Number missing')} · {String(ex?.extracted?.revisionLabel || 'Original')} · {Array.isArray(ex?.extracted?.lines) ? ex.extracted.lines.length : 0} lines
        </p>
        <label className="mt-4 flex gap-2 text-sm"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>I checked the customer, order number, revision, quantities and prices against the source.</label>
        <div className="mt-4">
          <Field label="Customer" required hint="The order is raised for this customer.">
            <Select value={poCustomer} onChange={(e) => { setReviewed(false); setPoCustomer(e.target.value); }}>
              <option value="">Choose a customer…</option>
              {(customers.data?.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteOpen} title="Delete document" tone="danger" confirmLabel="Delete" loading={remove.loading} requireText={doc.name}
        message={`This permanently deletes “${doc.name}”, all ${doc.currentVersion} version${doc.currentVersion === 1 ? '' : 's'} of the file and its extraction history. This cannot be undone.`}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={async () => { const r = await remove.run(undefined); if (r !== undefined) navigate('/documents'); }}
      />
    </div>
  );
}
