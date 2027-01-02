package com.revcheck.orders;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.common.exception.ApiException;
import com.revcheck.documents.DocumentRepository;
import com.revcheck.documents.entity.ExtractionJob;
import com.revcheck.intelligence.AiOrchestrationService;
import com.revcheck.intelligence.ExtractedDocument;
import com.revcheck.security.UserPrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class PurchaseOrderController {
    private final PurchaseOrderService service;
    private final com.revcheck.quotation.AgreedQuote agreed;

    @GetMapping("/accepted-quotes")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<List<com.revcheck.quotation.AgreedQuote.Option>> options(@RequestParam UUID customerId) {
        return ApiResponse.ok(agreed.options(customerId));
    }
    private final PurchaseOrderRepository orders;
    private final DocumentRepository documents;
    private final com.revcheck.documents.ExtractionJobRepository jobs;
    private final ObjectMapper json;

    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:read')")
    public ApiResponse<List<PurchaseOrder>> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize,
                                                 @RequestParam(required = false) String q, @RequestParam(required = false) String status,
                                                 @RequestParam(required = false) String risk, @RequestParam(required = false) UUID customerId,
                                                 @RequestParam(required = false) String verification,
            @RequestParam(required = false) String sortBy, @RequestParam(required = false) String sortDir) {
        UUID org = UserPrincipal.current().organizationId();
        String sort = sortBy != null && java.util.Set.of("number", "orderDate", "total", "deliveryDate").contains(sortBy) ? sortBy : "receivedAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.max(1, Math.min(100, pageSize)), Sort.by(direction, sort, "id"));
        var result = orders.findAll((root, criteria, cb) -> {
            var conditions = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            conditions.add(cb.equal(root.get("organizationId"), org));
            if (status != null && !status.isBlank()) conditions.add(cb.equal(root.get("status"), status));
            if (risk != null && !risk.isBlank()) conditions.add(cb.equal(root.get("riskLevel"), risk));
            if (verification != null && !verification.isBlank()) conditions.add(cb.equal(root.get("verificationStatus"), verification));
            if (customerId != null) conditions.add(cb.equal(root.get("customerId"), customerId));
            if (q != null && !q.isBlank()) {
                String term = q.trim().toLowerCase(java.util.Locale.ROOT);
                conditions.add(cb.or(cb.gt(cb.locate(cb.lower(root.get("number")), term), 0)));
            }
            return cb.and(conditions.toArray(jakarta.persistence.criteria.Predicate[]::new));
        }, p);
        return ApiResponse.ok(result.getContent(), new ApiResponse.Meta(result.getNumber()+1, result.getSize(), result.getTotalElements(), result.getTotalPages()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:read')")
    public ApiResponse<PurchaseOrderService.Detail> get(@PathVariable UUID id) { return ApiResponse.ok(service.detail(id)); }

    @PostMapping("/batch")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    @org.springframework.transaction.annotation.Transactional
    public ApiResponse<List<PurchaseOrder>> batch(@RequestBody List<PurchaseOrderService.OrderInput> batch) {
        if (batch.isEmpty() || batch.size()>20)
            throw com.revcheck.common.exception.ApiException.badRequest("Send between 1 and 20 orders.");
        var numbers = new java.util.HashSet<String>();
        var created = new java.util.ArrayList<PurchaseOrder>();
        int lines=0;
        for (var input : batch) {
            if (input==null || input.number()==null || input.number().isBlank() || input.number().length()>40
                    || !numbers.add(input.number().strip().toUpperCase(java.util.Locale.ROOT))
                    || input.customerId()==null || !input.customerId().equals(batch.get(0).customerId())
                    || input.currency()==null || !input.currency().matches("[A-Z]{3}") || !input.currency().equals(batch.get(0).currency())
                    || input.quotationId()!=null || input.revisionLabel()!=null
                    || input.lines()==null || input.lines().isEmpty() || input.lines().size()>200
                    || (lines+=input.lines().size())>500)
                throw com.revcheck.common.exception.ApiException.badRequest("Use distinct PO numbers for one customer and currency, up to 500 lines total.");
            for(var row:input.lines()) {
                if (row==null || row.description()==null || row.description().isBlank() || row.unit()==null || row.unit().isBlank()
                        || row.quantity()==null || row.quantity().signum()<=0 || row.quantity().scale()>4
                        || row.unitPrice()==null || row.unitPrice().signum()<0 || row.unitPrice().scale()>4
                        || (row.discountPct()!=null && (row.discountPct().signum()<0 || row.discountPct().compareTo(java.math.BigDecimal.valueOf(100))>0)))
                    throw com.revcheck.common.exception.ApiException.badRequest("Check the lines in "+input.number());
            }
            created.add(service.create(input));
        }
        return ApiResponse.ok(created);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> create(@Valid @RequestBody PurchaseOrderService.OrderInput input, @RequestParam(required=false) Integer version) { return ApiResponse.ok(service.create(input, version)); }

    /** Creates an order from an uploaded document's latest extraction (the "Upload PO → analyse" flow). */
    private final com.revcheck.customer.CustomerRepository customers;

    @org.springframework.transaction.annotation.Transactional
    @PostMapping("/from-document/{documentId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> fromDocument(@PathVariable UUID documentId, @RequestBody Map<String, Object> body) {
        var doc = documents.lockCurrent(documentId, UserPrincipal.current().organizationId()).orElseThrow(() -> ApiException.notFound("Document"));
        ExtractionJob job = jobs.findTopByDocumentIdOrderByCreatedAtDesc(documentId).orElseThrow(() -> ApiException.badRequest("The document has not been processed yet."));
        if (!"SUCCEEDED".equals(job.getStatus())) throw ApiException.conflict("EXTRACTION_NOT_READY", "Extraction has not succeeded for this document: " + (job.getErrorMessage() == null ? job.getStatus() : job.getErrorMessage()));
        ExtractedDocument ex = json.convertValue(job.getExtractedJson(), ExtractedDocument.class);
        UUID customerId = body.get("customerId") == null ? null : UUID.fromString(body.get("customerId").toString());
        if (customerId == null) throw ApiException.badRequest("customerId is required.");
        if (doc.getPurchaseOrderId() != null) throw ApiException.conflict("ALREADY_LINKED", "This document already has an order. Open that order instead.");
        if (!Boolean.TRUE.equals(body.get("reviewed")) || !job.getId().toString().equals(body.get("jobId"))
                || !java.util.Objects.equals(job.getSourceVersion(),doc.getCurrentVersion())
                || !doc.getSha256().equals(job.getSourceHash())) {
            throw ApiException.conflict("REVIEW_REQUIRED", "Reprocess older documents and confirm the latest extracted fields before creating an order.");
        }
        if (!"PURCHASE_ORDER".equals(ex.category()) && !"REVISED_PURCHASE_ORDER".equals(ex.category())
                || !java.util.Objects.equals(doc.getCategory(), ex.category()))
            throw ApiException.badRequest("Only a matching purchase order or revised purchase order can be converted.");
        if (ex.documentNumber() == null || ex.documentNumber().isBlank() || !ex.documentNumber().equals(body.get("number"))
                || ex.lines() == null || ex.lines().isEmpty() || ex.lines().stream().anyMatch(l ->
                l.quantity() == null || l.quantity().signum() <= 0 || l.unitPrice() == null || l.unitPrice().signum() < 0))
            throw ApiException.badRequest("Check the order number, quantities and prices. Use manual entry if lines are missing.");
        var customer = customers.findById(customerId).orElseThrow(() -> ApiException.notFound("Customer"));
        if (doc.getCustomerId() != null && !customerId.equals(doc.getCustomerId())
                || ex.customer() != null && ex.customer().name() != null && !ex.customer().name().isBlank()
                   && !customer.getName().trim().equalsIgnoreCase(ex.customer().name().trim()))
            throw ApiException.badRequest("Customer mismatch. Correct the document link or extracted customer name first.");
        doc.setCustomerId(customerId);
        PurchaseOrder po = service.createFromExtraction(customerId, ex, documentId, body.get("notes") == null ? null : body.get("notes").toString());
        doc.setPurchaseOrderId(po.getId());
        if (doc.getCategory() == null) doc.setCategory(ex.category());
        documents.save(doc);
        return ApiResponse.ok(po);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> update(@PathVariable UUID id, @Valid @RequestBody PurchaseOrderService.OrderInput input) { return ApiResponse.ok(service.updateHeader(id, input)); }

    @PostMapping("/{id}/revisions")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> revise(@PathVariable UUID id, @Valid @RequestBody PurchaseOrderService.OrderInput input) { return ApiResponse.ok(service.revise(id, input)); }

    @PostMapping("/{id}/revisions/from-document/{documentId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    @org.springframework.transaction.annotation.Transactional
    public ApiResponse<PurchaseOrder> reviseFromDocument(@PathVariable UUID id, @PathVariable UUID documentId, @RequestBody Map<String, Object> body) {
        var doc = documents.lockCurrent(documentId, UserPrincipal.current().organizationId()).orElseThrow(() -> ApiException.notFound("Document"));
        ExtractionJob job = jobs.findTopByDocumentIdOrderByCreatedAtDesc(documentId).orElseThrow(() -> ApiException.badRequest("The document has not been processed yet."));
        if (!"SUCCEEDED".equals(job.getStatus())) throw ApiException.conflict("EXTRACTION_NOT_READY", "Extraction has not succeeded for this document.");
        ExtractedDocument ex = json.convertValue(job.getExtractedJson(), ExtractedDocument.class);
        PurchaseOrder original = service.require(id);
        if (!Boolean.TRUE.equals(body.get("reviewed")) || !job.getId().toString().equals(body.get("jobId"))
                || !java.util.Objects.equals(job.getSourceVersion(),doc.getCurrentVersion())
                || !doc.getSha256().equals(job.getSourceHash()) || doc.getPurchaseOrderId() != null
                || !"REVISED_PURCHASE_ORDER".equals(ex.category()) || !ex.category().equals(doc.getCategory())
                || !original.getNumber().equalsIgnoreCase(ex.documentNumber())
                || !original.getCustomerId().equals(doc.getCustomerId()) || ex.lines() == null || ex.lines().isEmpty())
            throw ApiException.badRequest("Confirm a current, unlinked revision with the same customer and order number.");
        String label = ex.revisionLabel() == null ? service.nextRevisionLabel(original) : ex.revisionLabel().toUpperCase();
        List<PurchaseOrderService.LineInput> lines = new java.util.ArrayList<>();
        for (ExtractedDocument.Line l : ex.lines()) lines.add(new PurchaseOrderService.LineInput(null, l.description(), l.partNumber(), l.customerPartNumber(), l.materialGrade(), l.drawingNumber(), l.drawingRevision(), l.tolerances(), l.finish(), l.quantity(), l.unit(), l.unitPrice(), l.discountPct(), null, null, null, null, null, null, null, null));
        PurchaseOrderService.OrderInput input = new PurchaseOrderService.OrderInput(original.getCustomerId(), original.getNumber(), label, ex.currency(), ex.orderDate(), ex.paymentTermsDays(), ex.deliveryDate(), ex.deliveryDays(), ex.deliveryLocation(), ex.incoterms(), ex.freightResponsibility(), ex.packagingInstructions(), null, body.get("notes") == null ? original.getNotes() : body.get("notes").toString(), ex.discountPct(), ex.taxPct(), original.getAgreedVersion() == null ? null : original.getQuotationId(), lines);
        PurchaseOrder rev = service.create(input, original.getAgreedVersion());
        rev.setParentOrderId(id);
        rev.setSourceDocumentId(documentId);
        orders.save(rev);
        doc.setPurchaseOrderId(rev.getId());
        documents.save(doc);
        return ApiResponse.ok(rev);
    }

    @PutMapping("/{id}/lines/{lineId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<com.revcheck.orders.entity.PurchaseOrderLine> updateLine(@PathVariable UUID id, @PathVariable UUID lineId, @Valid @RequestBody PurchaseOrderService.LineInput input) {
        return ApiResponse.ok(service.updateLine(id, lineId, input));
    }

    public record ProductionUpdate(String status, java.math.BigDecimal progressPct) {}

    @PostMapping("/{id}/production")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> production(@PathVariable UUID id, @RequestBody ProductionUpdate body) {
        return ApiResponse.ok(service.updateProduction(id, body.status(), body.progressPct()));
    }

    @PostMapping("/{id}/link-quotation")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> link(@PathVariable UUID id, @RequestBody Map<String, UUID> body, @RequestParam(required=false) Integer version) { return ApiResponse.ok(service.linkQuotation(id, body.get("quotationId"), version)); }

    @PostMapping("/{id}/submit")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> submit(@PathVariable UUID id) { return ApiResponse.ok(service.submitForApproval(id)); }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<PurchaseOrder> cancel(@PathVariable UUID id, @RequestBody(required = false) Map<String, String> body) {
        service.cancel(id, body == null ? null : body.get("reason"));
        return ApiResponse.ok(service.require(id));
    }

    @GetMapping("/{id}/documents")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:read')")
    public ApiResponse<List<com.revcheck.documents.entity.Document>> documentsFor(@PathVariable UUID id) {
        return ApiResponse.list(documents.findByOrganizationIdAndPurchaseOrderId(UserPrincipal.current().organizationId(), id));
    }
}
