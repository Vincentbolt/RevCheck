package com.revcheck.intelligence;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.common.context.TenantContext;
import com.revcheck.common.exception.ApiException;
import com.revcheck.documents.*;
import com.revcheck.documents.entity.AiUsageRecord;
import com.revcheck.documents.entity.Document;
import com.revcheck.documents.entity.ExtractedField;
import com.revcheck.documents.entity.ExtractionJob;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Runs extraction jobs: text extraction → provider call (AI or deterministic fixture) → schema mapping →
 * confidence handling, usage recording, retries and per-field persistence. Runs asynchronously per document.
 */
@Slf4j
@Service
public class AiOrchestrationService {
    private final AiProperties props;
    private final OpenAiCompatibleProvider openai;
    private final AnthropicProvider anthropic;
    private final GeminiProvider gemini;
    private final FixtureExtractionProvider fixture;
    private final DocumentTextExtractor textExtractor;
    private final DocumentRepository documents;
    private final ExtractionJobRepository jobs;
    private final ExtractedFieldRepository fields;
    private final AiUsageRecordRepository usage;
    private final StorageService storage;
    private final ObjectMapper json;
    private final org.springframework.transaction.support.TransactionTemplate tx;

    public AiOrchestrationService(AiProperties props, OpenAiCompatibleProvider openai, AnthropicProvider anthropic, GeminiProvider gemini,
                                  FixtureExtractionProvider fixture, DocumentTextExtractor textExtractor, DocumentRepository documents,
                                  ExtractionJobRepository jobs, ExtractedFieldRepository fields, AiUsageRecordRepository usage, StorageService storage, ObjectMapper json,
                                  org.springframework.transaction.support.TransactionTemplate tx) {
        this.props = props; this.openai = openai; this.anthropic = anthropic; this.gemini = gemini; this.fixture = fixture;
        this.textExtractor = textExtractor; this.documents = documents; this.jobs = jobs; this.fields = fields; this.usage = usage; this.storage = storage; this.json = json;
        this.tx = tx;
    }

    public String activeProviderId() {
        AiProvider p = activeProvider();
        return p.id();
    }

    public boolean isFixtureMode() { return activeProvider() == fixture; }

    private AiProvider activeProvider() {
        return switch (props.getProvider().toLowerCase()) {
            case "openai", "azure-openai" -> openai.available() ? openai : fixture;
            case "anthropic" -> anthropic.available() ? anthropic : fixture;
            case "gemini" -> gemini.available() ? gemini : fixture;
            default -> fixture;
        };
    }

    /** Creates a PENDING job and processes it on the background executor. */
    @Transactional
    public ExtractionJob enqueue(UUID documentId, UUID organizationId) {
        com.revcheck.documents.entity.Document doc = documents.findById(documentId).orElseThrow(() -> ApiException.notFound("Document"));
        ExtractionJob job = new ExtractionJob();
        job.setDocumentId(documentId);
        job.setSourceVersion(doc.getCurrentVersion());
        job.setSourceHash(doc.getSha256());
        job.setOrganizationId(organizationId);
        job.setMode(isFixtureMode() ? "FIXTURE" : "AI");
        job.setProvider(activeProviderId());
        job.setPromptVersion(PromptCatalog.EXTRACTION_VERSION);
        doc.setStatus("PROCESSING");
        jobs.save(job);
        return job;
    }

    @Async("jobExecutor")
    public void processAsync(UUID jobId, UUID organizationId) {
        runAsTenant(organizationId, jobId);
    }

    /** Synchronous variant (used by tests and when async processing is disabled). Runs as the current tenant. */
    public ExtractionJob process(UUID jobId) {
        UUID org = jobs.findById(jobId).map(ExtractionJob::getOrganizationId).orElse(null);
        return runAsTenant(org, jobId);
    }

    /** Processes one job inside its tenant context; each persistence phase gets its own transaction when none is active,
     *  so a failed document is recorded as FAILED instead of leaving a stuck RUNNING job. */
    public ExtractionJob runAsTenant(UUID organizationId, UUID jobId) {
        try {
            return TenantContext.callAs(organizationId, () -> {
                // Phase 1 – claim the job.
                Phase p = tx.execute(status -> begin(jobId));
                if (p == null) return jobs.findById(jobId).orElse(null);
                long start = System.currentTimeMillis();
                Outcome outcome;
                try {
                    outcome = extract(p);
                } catch (Exception ex) {
                    log.warn("Extraction failed for document {} (attempt {}): {}", p.doc().getId(), p.job().getAttempt(), ex.getMessage());
                    outcome = new Outcome(null, null, 0, System.currentTimeMillis() - start, ex);
                }
                // Phase 2 – persist the result or the failure.
                final Outcome o = new Outcome(outcome.result(), outcome.text(), outcome.pages(), System.currentTimeMillis()-start, outcome.error());
                return tx.execute(status -> finish(p, o));
            });
        } catch (Exception e) {
            log.warn("Extraction job {} could not be processed: {}", jobId, abbreviate(e.getMessage()));
            return null;
        }
    }

    private record Phase(ExtractionJob job, Document doc, AiProvider provider) {}
    private record Outcome(ExtractedDocument result, String text, int pages, long ms, Exception error) {}

    private Phase begin(UUID jobId) {
        ExtractionJob job = jobs.findById(jobId).orElse(null);
        if (job == null) return null;
        Document doc = documents.lockCurrent(job.getDocumentId(), job.getOrganizationId()).orElse(null);
        if (doc == null) { job.setStatus("FAILED"); job.setErrorMessage("Document no longer exists"); job.setFinishedAt(Instant.now()); jobs.save(job); return null; }
        if (!"PENDING".equals(job.getStatus())) return null;
        if (!current(job,doc)) { supersede(job); return null; }
        job.setStatus("RUNNING");
        job.setStartedAt(Instant.now());
        job.setAttempt(job.getAttempt() + 1);
        job.setMode(isFixtureMode() ? "FIXTURE" : "AI");
        job.setProvider(activeProviderId());
        job.setPromptVersion(PromptCatalog.EXTRACTION_VERSION);
        doc.setStatus("PROCESSING");
        documents.save(doc);
        jobs.save(job);
        return new Phase(job, doc, activeProvider());
    }

    /** Phase outside the database transaction: storage read, text extraction and the provider call. */
    private Outcome extract(Phase p) throws Exception {
        Document doc = p.doc();
        byte[] bytes = storage.read(doc.getStorageKey());
        DocumentTextExtractor.Parsed parsed = textExtractor.parse(doc.getOriginalFilename(), doc.getContentType(), bytes, props.getMaxPagesPerDocument());
        String text = truncate(parsed.text());
        if (!props.isAllowCustomerData() && p.provider() != fixture) {
            throw new IllegalStateException("Sending customer documents to external AI providers is disabled for this deployment (revcheck.ai.allow-customer-data=false).");
        }
        ExtractedDocument result = p.provider().extract(new ExtractionInput(doc.getOriginalFilename(), doc.getContentType(), text, parsed.images(), doc.getCategory()));
        validate(result);
        return new Outcome(result, text, parsed.pages(), 0, null);
    }

    private boolean current(ExtractionJob job, Document doc) {
        return doc != null && java.util.Objects.equals(job.getSourceVersion(),doc.getCurrentVersion())
            && java.util.Objects.equals(job.getSourceHash(),doc.getSha256())
            && jobs.findTopByDocumentIdOrderByCreatedAtDesc(doc.getId()).map(j -> j.getId().equals(job.getId())).orElse(false);
    }

    private ExtractionJob supersede(ExtractionJob job) {
        job.setStatus("FAILED");
        job.setErrorMessage("Superseded by a newer extraction or version. Reprocess the current version if needed.");
        job.setFinishedAt(Instant.now());
        return jobs.save(job);
    }

    private ExtractionJob finish(Phase p, Outcome o) {
        ExtractionJob job = p.job();
        Document doc = documents.lockCurrent(job.getDocumentId(),job.getOrganizationId()).orElse(null);
        if (doc == null) return null;
        if (!current(job, doc)) return supersede(job);
        AiProvider provider = p.provider();
        if (o.error() == null) {
            ExtractedDocument result = o.result();
            job.setTextContent(o.text());
            doc.setPageCount(o.pages());
            job.setExtractedJson(json.valueToTree(result));
            job.setConfidence(BigDecimal.valueOf(result.overallConfidence() == null ? 0 : result.overallConfidence()));
            if (doc.getCategory() == null) doc.setCategory(result.category());
            persistFields(job, result);
            double threshold = props.getConfidenceThreshold();
            job.setStatus("SUCCEEDED");
            doc.setStatus("PROCESSED");
            if (result.overallConfidence() != null && result.overallConfidence() < threshold) {
                job.setErrorMessage("Low extraction confidence (" + Math.round(result.overallConfidence() * 100) + "%). Fields below " + Math.round(threshold * 100) + "% require human confirmation.");
            }
            recordUsage(provider, "EXTRACTION", tokens(provider), o.ms(), true);
        } else {
            recordUsage(provider, "EXTRACTION", 0, o.ms(), false);
            if (job.getAttempt() < Math.max(1, props.getMaxAttempts()) && provider != fixture) {
                job.setStatus("PENDING");
                doc.setStatus("UPLOADED");
                job.setErrorMessage("Attempt " + job.getAttempt() + " failed: " + abbreviate(o.error().getMessage()));
            } else {
                job.setStatus("FAILED");
                job.setErrorMessage(abbreviate(o.error().getMessage()));
                doc.setStatus("FAILED");
            }
        }
        job.setFinishedAt(Instant.now());
        job.setDurationMs((int) Math.min(Integer.MAX_VALUE, o.ms()));
        jobs.save(job);
        documents.save(doc);
        return job;
    }

    private void validate(ExtractedDocument r) {
        if (r == null) throw new IllegalStateException("Provider returned no result");
        if (r.lines() == null) throw new IllegalStateException("Provider output did not contain a 'lines' array (schema validation failed)");
    }

    private void persistFields(ExtractionJob job, ExtractedDocument r) {
        fields.deleteAll(fields.findByExtractionJobIdOrderByFieldName(job.getId()));
        Map<String, Double> fc = r.fieldConfidence() == null ? Map.of() : r.fieldConfidence();
        addField(job, "category", r.category(), r.confidenceOf("category"), null);
        addField(job, "documentNumber", r.documentNumber(), r.confidenceOf("documentNumber"), null, findSource(job.getTextContent(), r.documentNumber()));
        addField(job, "revisionLabel", r.revisionLabel(), r.confidenceOf("revisionLabel"), null);
        addField(job, "orderDate", r.orderDate() == null ? null : r.orderDate().toString(), r.confidenceOf("orderDate"), null);
        addField(job, "currency", r.currency(), r.confidenceOf("currency"), null);
        addField(job, "paymentTermsDays", r.paymentTermsDays() == null ? null : r.paymentTermsDays().toString(), r.confidenceOf("paymentTermsDays"), null);
        addField(job, "deliveryDate", r.deliveryDate() == null ? null : r.deliveryDate().toString(), r.confidenceOf("deliveryDate"), null);
        addField(job, "deliveryDays", r.deliveryDays() == null ? null : r.deliveryDays().toString(), r.confidenceOf("deliveryDays"), null);
        addField(job, "deliveryLocation", r.deliveryLocation(), r.confidenceOf("deliveryLocation"), null);
        addField(job, "incoterms", r.incoterms(), r.confidenceOf("incoterms"), null);
        addField(job, "freightResponsibility", r.freightResponsibility(), r.confidenceOf("freightResponsibility"), null);
        addField(job, "packagingInstructions", r.packagingInstructions(), r.confidenceOf("packagingInstructions"), null);
        addField(job, "notes", r.notes(), r.confidenceOf("notes"), null);
        addField(job, "customer.name", r.customer() == null ? null : r.customer().name(), r.confidenceOf("customer"), null);
        int i = 0;
        for (ExtractedDocument.Line l : r.lines()) {
            String p = "lines[" + i++ + "].";
            double c = l.confidence() == null ? 0.8 : l.confidence();
            String src = findSource(job.getTextContent(), l.partNumber() != null ? l.partNumber() : l.description());
            addField(job, p + "description", l.description(), c, l.pageNumber(), src);
            addField(job, p + "partNumber", l.partNumber(), c, l.pageNumber());
            addField(job, p + "customerPartNumber", l.customerPartNumber(), c, l.pageNumber());
            addField(job, p + "quantity", l.quantity() == null ? null : l.quantity().toPlainString(), c, l.pageNumber());
            addField(job, p + "unit", l.unit(), c, l.pageNumber());
            addField(job, p + "unitPrice", l.unitPrice() == null ? null : l.unitPrice().toPlainString(), c, l.pageNumber());
            addField(job, p + "materialGrade", l.materialGrade(), c, l.pageNumber());
            addField(job, p + "drawingNumber", l.drawingNumber(), c, l.pageNumber());
            addField(job, p + "drawingRevision", l.drawingRevision(), c, l.pageNumber());
            addField(job, p + "finish", l.finish(), c, l.pageNumber());
        }
    }

    private void addField(ExtractionJob job, String name, String value, Double confidence, Integer page) {
        addField(job, name, value, confidence, page, null);
    }

    private void addField(ExtractionJob job, String name, String value, Double confidence, Integer page, String sourceText) {
        if (value == null) return;
        ExtractedField f = new ExtractedField();
        f.setExtractionJobId(job.getId());
        f.setFieldName(name);
        f.setFieldValue(value);
        f.setConfidence(BigDecimal.valueOf(confidence == null ? 0 : Math.max(0, Math.min(1, confidence))).setScale(4, RoundingMode.HALF_UP));
        f.setPageNumber(page);
        f.setSourceText(sourceText != null && sourceText.length() > 1900 ? sourceText.substring(0, 1900) : sourceText);
        fields.save(f);
    }

    private String findSource(String text, String value) {
        if (text == null || value == null) return null;
        int idx = text.indexOf(value);
        if (idx < 0) return null;
        int start = Math.max(0, idx - 60), end = Math.min(text.length(), idx + value.length() + 60);
        return text.substring(start, end).replaceAll("\\s+", " ");
    }

    private int tokens(AiProvider p) { return p == openai ? openai.lastUsage().tokensIn() + openai.lastUsage().tokensOut() : 0; }

    private void recordUsage(AiProvider provider, String op, int tokens, long ms, boolean ok) {
        AiUsageRecord r = new AiUsageRecord();
        r.setProvider(provider.id());
        r.setModel(provider.model());
        r.setOperation(op);
        r.setTokensIn(tokens / 2);
        r.setTokensOut(tokens - tokens / 2);
        r.setDurationMs((int) Math.min(Integer.MAX_VALUE, ms));
        r.setSuccess(ok);
        r.setCostUsd(BigDecimal.valueOf(tokens / 2.0 * props.getPriceInPerMillion() / 1_000_000 + (tokens - tokens / 2.0) * props.getPriceOutPerMillion() / 1_000_000).setScale(6, RoundingMode.HALF_UP));
        usage.save(r);
    }

    /** Scheduled sweeper: retries PENDING jobs (after a transient provider failure) and re-runs stale RUNNING jobs. */
    /**
     * Scheduled sweeper: retries PENDING jobs (after a transient provider failure) and re-runs stale RUNNING jobs.
     * Each job runs under its own organization's tenant context and in its own transaction, so one failing
     * document can neither roll back the others nor write rows to the wrong tenant.
     */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelayString = "60000")
    public void sweepPending() {
        List<ExtractionJob> pending = new java.util.ArrayList<>(jobs.findByStatus("PENDING"));
        for (ExtractionJob j : jobs.findByStatus("RUNNING")) {
            if (j.getStartedAt() != null && j.getStartedAt().isBefore(Instant.now().minusSeconds(600))) pending.add(j);
        }
        for (ExtractionJob j : pending) runAsTenant(j.getOrganizationId(), j.getId());
    }

    private static String truncate(String s) { return s != null && s.length() > 200_000 ? s.substring(0, 200_000).replaceAll("[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F]", "") : s == null ? null : s.replaceAll("[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F]", ""); }
    private static String abbreviate(String s) { return s == null ? "Unknown error" : (s.length() > 900 ? s.substring(0, 900) : s); }

    public record ProviderStatus(String configured, String active, String model, boolean fixtureMode, double confidenceThreshold) {}
    public ProviderStatus status() {
        AiProvider p = activeProvider();
        return new ProviderStatus(props.getProvider(), p.id(), p.model(), p == fixture, props.getConfidenceThreshold());
    }
}
