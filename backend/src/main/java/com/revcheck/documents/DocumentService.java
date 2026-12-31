package com.revcheck.documents;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.documents.entity.*;
import com.revcheck.intelligence.AiOrchestrationService;
import com.revcheck.organization.AuditService;
import com.revcheck.security.UserPrincipal;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DocumentService {
    private static final Set<String> ALLOWED = Set.of("pdf", "csv", "xlsx", "xls", "docx", "jpg", "jpeg", "png", "eml", "txt");
    private static final Set<String> CATEGORIES = Set.of("RFQ", "QUOTATION", "PURCHASE_ORDER", "REVISED_PURCHASE_ORDER", "ENGINEERING_DRAWING", "BOM",
            "COMMERCIAL_AGREEMENT", "CUSTOMER_AMENDMENT", "DELIVERY_INSTRUCTION", "INVOICE", "CREDIT_NOTE", "INSPECTION_REQUIREMENT");

    private final DocumentRepository documents;
    private final DocumentVersionRepository versions;
    private final ExtractionJobRepository jobs;
    private final ExtractedFieldRepository fields;
    private final AiCorrectionRepository corrections;
    private final StorageService storage;
    private final AiOrchestrationService ai;
    private final SequenceService sequences;
    private final AuditService audit;
    private final ObjectMapper json;

    @Value("${revcheck.storage.max-file-size-mb:25}")
    private long maxFileSizeMb;
    @Value("${revcheck.security.jwt-secret}")
    private String signingSecret;
    @Value("${revcheck.documents.async-processing:true}")
    private boolean asyncProcessing;

    @PostConstruct
    void init() { if (signingSecret != null && signingSecret.getBytes(StandardCharsets.UTF_8).length < 32) signingSecret = signingSecret + "0123456789abcdef0123456789abcdef"; }

    private String validatedType(MultipartFile file) {
        if (file == null || file.isEmpty()) throw ApiException.badRequest("Please choose a file to upload.");
        if (file.getSize() > maxFileSizeMb * 1024 * 1024) throw ApiException.badRequest("File exceeds the " + maxFileSizeMb + " MB limit.");
        String original = file.getOriginalFilename() == null ? "document" : file.getOriginalFilename();
        String ext = original.contains(".") ? original.substring(original.lastIndexOf('.') + 1).toLowerCase() : "";
        if (!ALLOWED.contains(ext)) throw ApiException.badRequest("Unsupported file type ." + ext + ". Allowed: " + String.join(", ", ALLOWED));
        return switch (ext) {
            case "pdf" -> "application/pdf";
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            case "csv" -> "text/csv";
            case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case "xls" -> "application/vnd.ms-excel";
            case "eml" -> "message/rfc822";
            default -> "text/plain";
        };
    }

    private byte[] checkedBytes(MultipartFile file, String type) throws IOException {
        byte[] bytes = file.getBytes();
        String prefix = HexFormat.of().formatHex(bytes, 0, Math.min(bytes.length, 8));
        boolean valid = switch (type) {
            case "application/pdf" -> prefix.startsWith("255044462d");
            case "image/png" -> prefix.startsWith("89504e470d0a1a0a");
            case "image/jpeg" -> prefix.startsWith("ffd8ff");
            case "application/vnd.ms-excel" -> prefix.startsWith("d0cf11e0a1b11ae1");
            default -> type.contains("openxml") ? prefix.startsWith("504b0304") :
                    new String(bytes, 0, Math.min(bytes.length, 1024), StandardCharsets.UTF_8).indexOf(0) < 0;
        };
        if (!valid) throw ApiException.badRequest("File content does not match its extension.");
        return bytes;
    }

    public record Uploaded(Document document, ExtractionJob job, boolean duplicate) {}

    @Transactional
    public Uploaded upload(MultipartFile file, String category, String name, UUID customerId, UUID purchaseOrderId, UUID quotationId) throws IOException {
        String ct = validatedType(file);
        String original = file.getOriginalFilename();
        byte[] bytes = checkedBytes(file, ct);
        if (category != null && !category.isBlank() && !CATEGORIES.contains(category.toUpperCase()))
            throw ApiException.badRequest("Unknown document category.");
        String hash = sha256Hex(bytes);
        UUID org = UserPrincipal.current().organizationId();

        Document dup = documents.findFirstByOrganizationIdAndSha256OrderByCreatedAtAsc(org, hash).orElse(null);
        Document d = new Document();
        d.setOrganizationId(org);
        d.setName(name != null && !name.isBlank() ? name.trim() : original);
        d.setOriginalFilename(original);
        d.setCategory(category == null || category.isBlank() ? null : category.toUpperCase());
        d.setContentType(ct);
        d.setSizeBytes(bytes.length);
        d.setSha256(hash);
        d.setCustomerId(customerId);
        d.setPurchaseOrderId(purchaseOrderId);
        d.setQuotationId(quotationId);
        d.setUploadedBy(UserPrincipal.current().userId());
        d.setDuplicate(dup != null);
        d.setDuplicateOfId(dup == null ? null : dup.getId());
        d.setStorageKey(storage.store(bytes, original, ct));
        documents.save(d);
        DocumentVersion v = new DocumentVersion();
        v.setDocumentId(d.getId());
        v.setVersion(1);
        v.setStorageKey(d.getStorageKey());
        v.setSha256(hash);
        v.setSizeBytes(bytes.length);
        v.setUploadedBy(d.getUploadedBy());
        versions.save(v);
        ExtractionJob job = ai.enqueue(d.getId(), org);
        if (dup != null) d.setStatus("DUPLICATE");
        audit.log("DOCUMENT_UPLOADED", "Document", d.getId(), d.getName(), null, null);
        kickOff(job, org, d);
        return new Uploaded(d, job, dup != null);
    }

    /** Adds a new version to an existing document (e.g. revised purchase order). */
    @Transactional
    public Document addVersion(UUID documentId, MultipartFile file) throws IOException {
        String ct = validatedType(file);
        byte[] bytes = checkedBytes(file, ct);
        Document d = documents.lockCurrent(documentId, UserPrincipal.current().organizationId()).orElseThrow(() -> ApiException.notFound("Document"));
        d.setContentType(ct);
        String hash = sha256Hex(bytes);
        String key = storage.store(bytes, file.getOriginalFilename(), ct);
        DocumentVersion v = new DocumentVersion();
        v.setDocumentId(d.getId());
        v.setVersion(d.getCurrentVersion() + 1);
        v.setStorageKey(key);
        v.setSha256(hash);
        v.setSizeBytes(bytes.length);
        v.setUploadedBy(UserPrincipal.current().userId());
        versions.save(v);
        d.setCurrentVersion(v.getVersion());
        d.setStorageKey(key);
        d.setSha256(hash);
        d.setSizeBytes(bytes.length);
        d.setOriginalFilename(file.getOriginalFilename());
        ExtractionJob job = ai.enqueue(d.getId(), d.getOrganizationId());
        audit.log("DOCUMENT_VERSION_ADDED", "Document", d.getId(), d.getName(), null, null);
        kickOff(job, d.getOrganizationId(), d);
        return d;
    }

    /** Starts background extraction once the upload transaction has committed (avoids the job not being visible yet). */
    private void kickOff(ExtractionJob job, UUID org, Document d) {
        if (!asyncProcessing) return;
        UUID jobId = job.getId();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { ai.processAsync(jobId, org); }
        });
    }

    @Transactional
    public ExtractionJob reprocess(UUID documentId) {
        Document d = require(documentId);
        ExtractionJob job = ai.enqueue(d.getId(), d.getOrganizationId());
        ai.process(job.getId());
        return job;
    }

    @Transactional
    public Document update(UUID documentId, String category, String name, UUID customerId, UUID purchaseOrderId, UUID quotationId, String notes) {
        Document d = require(documentId);
        if (category != null) {
            if (!CATEGORIES.contains(category.toUpperCase())) throw ApiException.badRequest("Unknown document category.");
            d.setCategory(category.toUpperCase());
        }
        if (name != null && !name.isBlank()) d.setName(name.trim());
        d.setCustomerId(customerId);
        d.setPurchaseOrderId(purchaseOrderId);
        d.setQuotationId(quotationId);
        if (notes != null) d.setNotes(notes);
        audit.log("DOCUMENT_UPDATED", "Document", d.getId(), d.getName(), null, null);
        return d;
    }

    @Transactional
    public void delete(UUID documentId) {
        Document d = require(documentId);
        var keys = versions.findByDocumentIdOrderByVersionDesc(d.getId()).stream().map(DocumentVersion::getStorageKey).toList();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { keys.forEach(storage::delete); }
        });
        documents.delete(d);
        audit.log("DOCUMENT_DELETED", "Document", documentId, d.getName(), null, null);
    }

    @Transactional
    public ExtractedField correctField(UUID fieldId, String newValue) {
        ExtractedField f = fields.findById(fieldId).orElseThrow(() -> ApiException.notFound("Extracted field"));
        ExtractionJob job = jobs.findById(f.getExtractionJobId()).orElseThrow(() -> ApiException.notFound("Extraction job"));
        if (newValue == null || newValue.isBlank()) throw ApiException.badRequest("Enter a field value.");
        newValue = newValue.trim();
        AiCorrection c = new AiCorrection();
        c.setExtractedFieldId(f.getId());
        c.setOldValue(f.getFieldValue());
        c.setNewValue(newValue);
        c.setCorrectedBy(UserPrincipal.current().userId());
        corrections.save(c);
        f.setFieldValue(newValue);
        f.setCorrected(true);
        try {
            JsonNode root = job.getExtractedJson().deepCopy();
            String[] path = f.getFieldName().replace("]", "").replace("[", ".").split("\\.");
            JsonNode current = root;
            for (int i = 0; i < path.length - 1; i++) {
                current = current.isArray() ? current.path(Integer.parseInt(path[i])) : current.path(path[i]);
            }
            var node = (com.fasterxml.jackson.databind.node.ObjectNode) current;
            String leaf = path[path.length - 1];
            if (node.path(leaf).isNumber()) {
                java.math.BigDecimal n = new java.math.BigDecimal(newValue);
                if (n.signum() < 0 || ("quantity".equals(leaf) && n.signum() == 0)
                        || n.scale() > 4 || n.scale() < -14 || n.precision() - n.scale() > 14) throw new IllegalArgumentException();
                if (node.path(leaf).isIntegralNumber() && leaf.endsWith("Days")) node.put(leaf,n.intValueExact());
                else node.put(leaf,n);
            } else node.put(leaf, newValue);
            json.convertValue(root, com.revcheck.intelligence.ExtractedDocument.class);
            job.setExtractedJson(root);
        } catch (RuntimeException e) {
            throw ApiException.badRequest("Check the field format, quantity and decimal precision.");
        }
        audit.log("EXTRACTION_CORRECTED", "Document", job.getDocumentId(), f.getFieldName(), null, null);
        return f;
    }

    public byte[] content(UUID documentId) {
        Document d = require(documentId);
        return storage.read(d.getStorageKey());
    }

    public Document require(UUID id) {
        Document d = documents.findById(id).orElseThrow(() -> ApiException.notFound("Document"));
        return d;
    }

    // ───────────────────────── Short-lived access links (for <iframe>/<img> previews) ─────────────────────────

    public String signedLink(UUID documentId, long ttlSeconds) {
        long exp = System.currentTimeMillis() / 1000 + ttlSeconds;
        return "/api/v1/documents/" + documentId + "/content?exp=" + exp + "&sig=" + sign(documentId + ":" + exp);
    }

    public boolean verifyLink(UUID documentId, long exp, String sig) {
        if (exp < System.currentTimeMillis() / 1000) return false;
        return constantEq(sign(documentId + ":" + exp), sig == null ? "" : sig);
    }

    private String sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    static String sha256Hex(byte[] bytes) {
        try { return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes)); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    private static boolean constantEq(String a, String b) {
        if (a.length() != b.length()) return false;
        int r = 0; for (int i = 0; i < a.length(); i++) r |= a.charAt(i) ^ b.charAt(i); return r == 0;
    }
}
