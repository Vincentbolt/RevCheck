package com.revcheck.documents;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.documents.entity.*;
import com.revcheck.intelligence.AiOrchestrationService;
import com.revcheck.intelligence.ExtractedDocument;
import com.revcheck.security.UserPrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/documents")
@RequiredArgsConstructor
public class DocumentController {
    private final DocumentService service;
    private final DocumentRepository documents;
    private final ExtractionJobRepository jobs;
    private final ExtractedFieldRepository fields;
    private final AiOrchestrationService ai;
    private final ObjectMapper json;

    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:read')")
    public ApiResponse<List<Document>> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize,
                                            @RequestParam(required = false) String q, @RequestParam(required = false) String status,
                                            @RequestParam(required = false) String category, @RequestParam(required = false) UUID purchaseOrderId,
            @RequestParam(required = false) String sortBy, @RequestParam(required = false) String sortDir) {
        UUID org = UserPrincipal.current().organizationId();
        String sort = sortBy != null && java.util.Set.of("name", "category", "sizeBytes").contains(sortBy) ? sortBy : "createdAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.max(1, Math.min(100, pageSize)), Sort.by(direction, sort, "id"));
        var result = documents.findAll((root, criteria, cb) -> {
            var conditions = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            conditions.add(cb.equal(root.get("organizationId"), org));
            if (status != null && !status.isBlank()) conditions.add(cb.equal(root.get("status"), status));
            if (category != null && !category.isBlank()) conditions.add(cb.equal(root.get("category"), category));
            if (purchaseOrderId != null) conditions.add(cb.equal(root.get("purchaseOrderId"), purchaseOrderId));
            if (q != null && !q.isBlank()) {
                String term = q.trim().toLowerCase(java.util.Locale.ROOT);
                conditions.add(cb.or(cb.gt(cb.locate(cb.lower(root.get("name")), term), 0),
                    cb.gt(cb.locate(cb.lower(root.get("originalFilename")), term), 0),
                    cb.gt(cb.locate(cb.lower(root.get("category")), term), 0)));
            }
            return cb.and(conditions.toArray(jakarta.persistence.criteria.Predicate[]::new));
        }, p);
        return ApiResponse.ok(result.getContent(), new ApiResponse.Meta(result.getNumber()+1, result.getSize(), result.getTotalElements(), result.getTotalPages()));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:write')")
    public ApiResponse<DocumentService.Uploaded> upload(@RequestParam("file") MultipartFile file,
                                                        @RequestParam(required = false) String category, @RequestParam(required = false) String name,
                                                        @RequestParam(required = false) UUID customerId, @RequestParam(required = false) UUID purchaseOrderId,
                                                        @RequestParam(required = false) UUID quotationId) throws Exception {
        return ApiResponse.ok(service.upload(file, category, name, customerId, purchaseOrderId, quotationId));
    }

    @PostMapping(value = "/{id}/versions", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:write')")
    public ApiResponse<Document> addVersion(@PathVariable UUID id, @RequestParam("file") MultipartFile file) throws Exception {
        return ApiResponse.ok(service.addVersion(id, file));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:read')")
    public ApiResponse<DocumentView> get(@PathVariable UUID id) {
        Document d = service.require(id);
        ExtractionJob latest = jobs.findTopByDocumentIdOrderByCreatedAtDesc(id).orElse(null);
        return ApiResponse.ok(new DocumentView(d, jobs.findByDocumentIdOrderByCreatedAtDesc(id), latest == null ? List.of() : fields.findByExtractionJobIdOrderByFieldName(latest.getId()), service.signedLink(id, 3600)));
    }

    public record DocumentView(Document document, List<ExtractionJob> jobs, List<ExtractedField> fields, String previewUrl) {}

    @GetMapping("/{id}/content")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:read')")
    public ResponseEntity<byte[]> content(@PathVariable UUID id, @RequestParam(required = false) Long exp, @RequestParam(required = false) String sig) {
        boolean signed = exp != null && sig != null && service.verifyLink(id, exp, sig);
        boolean authenticated = UserPrincipal.currentOrNull() != null;
        if (!signed && !authenticated) throw ApiException.forbidden("A valid access link or an active session is required.");
        Document d = service.require(id);
        byte[] bytes = service.content(id);
        MediaType type = d.getContentType() == null ? MediaType.APPLICATION_OCTET_STREAM : MediaType.parseMediaType(d.getContentType());
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + d.getOriginalFilename().replace("\"", "") + "\"")
                .header("X-Content-Type-Options", "nosniff").contentType(type).body(bytes);
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:write')")
    public ApiResponse<Document> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
        return ApiResponse.ok(service.update(id, str(body, "category"), str(body, "name"), uuid(body, "customerId"), uuid(body, "purchaseOrderId"), uuid(body, "quotationId"), str(body, "notes")));
    }

    @PostMapping("/{id}/reprocess")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:write')")
    public ApiResponse<ExtractionJob> reprocess(@PathVariable UUID id) { return ApiResponse.ok(service.reprocess(id)); }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:write')")
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        service.delete(id);
        return ApiResponse.ok(null);
    }

    @GetMapping("/fields/{fieldId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:read')")
    public ApiResponse<ExtractedField> field(@PathVariable UUID fieldId) {
        return ApiResponse.ok(fields.findById(fieldId).orElseThrow(() -> ApiException.notFound("Extracted field")));
    }

    @PutMapping("/fields/{fieldId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:write')")
    public ApiResponse<ExtractedField> correct(@PathVariable UUID fieldId, @RequestBody Map<String, String> body) {
        return ApiResponse.ok(service.correctField(fieldId, body.get("value")));
    }

    @GetMapping("/{id}/extraction")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:read')")
    @Transactional(readOnly = true)
    public ApiResponse<ExtractionView> extraction(@PathVariable UUID id) {
        service.require(id);
        ExtractionJob latest = jobs.findTopByDocumentIdOrderByCreatedAtDesc(id).orElseThrow(() -> ApiException.notFound("Extraction"));
        ExtractedDocument doc = latest.getExtractedJson() == null ? null : json.convertValue(latest.getExtractedJson(), ExtractedDocument.class);
        return ApiResponse.ok(new ExtractionView(latest.getId(), latest.getMode(), latest.getProvider(), latest.getModel(), latest.getStatus(), latest.getConfidence(), latest.getErrorMessage(), doc, fields.findByExtractionJobIdOrderByFieldName(latest.getId()), latest.getTextContent()));
    }

    public record ExtractionView(UUID jobId, String mode, String provider, String model, String status, java.math.BigDecimal confidence, String errorMessage,
                                 ExtractedDocument extracted, List<ExtractedField> fields, String textContent) {}

    @GetMapping("/ai/status")
    public ApiResponse<AiOrchestrationService.ProviderStatus> aiStatus() { return ApiResponse.ok(ai.status()); }

    @GetMapping(value = "/{id}/text", produces = MediaType.TEXT_PLAIN_VALUE)
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:documents:read')")
    public ResponseEntity<String> text(@PathVariable UUID id) {
        service.require(id);
        String t = jobs.findTopByDocumentIdOrderByCreatedAtDesc(id).map(ExtractionJob::getTextContent).orElse("");
        return ResponseEntity.ok().contentType(MediaType.TEXT_PLAIN).body(t == null ? "" : t);
    }

    private static String str(Map<String, Object> m, String k) { Object v = m.get(k); return v == null ? null : v.toString(); }
    private static UUID uuid(Map<String, Object> m, String k) { Object v = m.get(k); return v == null || v.toString().isBlank() ? null : UUID.fromString(v.toString()); }
}
