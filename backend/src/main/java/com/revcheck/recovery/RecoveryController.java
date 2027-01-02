package com.revcheck.recovery;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.financial.BenefitService;
import com.revcheck.recovery.entity.*;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class RecoveryController {
    private final InvoiceService invoices;
    private final InvoiceRepository invoiceRepository;
    private final RevenueRecoveryRepository recoveries;
    private final BenefitService benefits;
    private final BenefitRecordRepository benefitRecords;

    public record PaymentRequest(@NotNull @DecimalMin("0.01") BigDecimal amount, String method, String reference, UUID requestId) {}
    public record BenefitRequest(@NotBlank String type, BigDecimal amount, BigDecimal hoursSaved, String description) {}
    public record DecisionRequest(@jakarta.validation.constraints.NotNull Boolean verify, @jakarta.validation.constraints.Size(max=300) String reason) {}

    // ── Invoices ────────────────────────────────────────────────────────
    @GetMapping("/invoices")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:recovery:read')")
    public ApiResponse<List<Invoice>> invoices(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize, @RequestParam(required = false) String status, @RequestParam(required = false) String q,
            @RequestParam(required = false) String sortBy, @RequestParam(required = false) String sortDir) {
        UUID org = UserPrincipal.current().organizationId();
        String sort = sortBy != null && java.util.Set.of("number", "total", "issuedAt").contains(sortBy) ? sortBy : "createdAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.max(1, Math.min(100, pageSize)), Sort.by(direction, sort, "id"));
        var result = invoiceRepository.findAll((root, criteria, cb) -> {
            var conditions = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            conditions.add(cb.equal(root.get("organizationId"), org));
            if (status != null && !status.isBlank()) conditions.add(cb.equal(root.get("status"), status));
            if (q != null && !q.isBlank()) {
                String term = q.trim().toLowerCase(java.util.Locale.ROOT);
                conditions.add(cb.or(cb.gt(cb.locate(cb.lower(root.get("number")), term), 0)));
            }
            return cb.and(conditions.toArray(jakarta.persistence.criteria.Predicate[]::new));
        }, p);
        return ApiResponse.ok(result.getContent(), new ApiResponse.Meta(result.getNumber()+1, result.getSize(), result.getTotalElements(), result.getTotalPages()));
    }

    @GetMapping("/invoices/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:recovery:read')")
    public ApiResponse<InvoiceService.Detail> invoice(@PathVariable UUID id) { return ApiResponse.ok(invoices.detail(id)); }

    @PostMapping("/invoices")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<Invoice> create(@Valid @RequestBody InvoiceService.InvoiceInput input) { return ApiResponse.ok(invoices.create(input)); }

    @GetMapping("/invoices/from-order/{orderId}/billed")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<java.util.Map<UUID,BigDecimal>> billed(@PathVariable UUID orderId) {
        return ApiResponse.ok(invoices.billedForOrder(orderId));
    }

    public record Partial(@NotNull BigDecimal taxAmount, @NotNull java.util.Map<UUID,BigDecimal> targets) {}

    @PostMapping("/invoices/from-order/{orderId}/partial")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<Invoice> partial(@PathVariable UUID orderId, @Valid @RequestBody Partial body) {
        return ApiResponse.ok(invoices.createFromOrder(orderId,body.taxAmount(),false,body.targets()));
    }

    @PostMapping("/invoices/from-order/{orderId}")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<Invoice> fromOrder(@PathVariable UUID orderId, @RequestParam(defaultValue = "true") boolean includeApprovedChanges, @RequestParam(required = false) BigDecimal taxAmount) {
        return ApiResponse.ok(invoices.createFromOrder(orderId, taxAmount, includeApprovedChanges));
    }

    @PostMapping("/invoices/{id}/reconcile")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<Invoice> reconcile(@PathVariable UUID id) { return ApiResponse.ok(invoices.reconcile(id)); }

    public record CreditRequest(@NotBlank @Size(max=80) String reference, @NotBlank @Size(max=300) String reason,
                                @NotNull @Positive @Digits(integer=16,fraction=2) BigDecimal amount) {}

    @PostMapping("/invoices/{id}/credits")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:benefits:verify')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<Invoice> credit(@PathVariable UUID id, @Valid @RequestBody CreditRequest body) {
        return ApiResponse.ok(invoices.credit(id, body.reference(), body.reason(), body.amount()));
    }

    @PostMapping("/invoices/{id}/payments")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<Invoice> pay(@PathVariable UUID id, @Valid @RequestBody PaymentRequest r) { return ApiResponse.ok(invoices.recordPayment(id, r.amount(), r.method(), r.reference(), r.requestId())); }

    // ── Revenue recovery ────────────────────────────────────────────────
    @GetMapping("/recovery")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:recovery:read')")
    public ApiResponse<List<RevenueRecovery>> recovery(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize, @RequestParam(required = false) String status) {
        UUID org = UserPrincipal.current().organizationId();
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.min(200, pageSize), Sort.by(Sort.Direction.DESC, "createdAt"));
        var r = status != null && !status.isBlank() ? recoveries.findByOrganizationIdAndStatusOrderByCreatedAtDesc(org, status, p) : recoveries.findByOrganizationIdOrderByCreatedAtDesc(org, p);
        return ApiResponse.page(r);
    }

    @PostMapping("/recovery/{id}/waive")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<RevenueRecovery> waive(@PathVariable UUID id) {
        RevenueRecovery r = recoveries.findById(id).orElseThrow(() -> com.revcheck.common.exception.ApiException.notFound("Recovery record"));
        r.setStatus("WAIVED");
        r.setWaivedAt(java.time.Instant.now());
        return ApiResponse.ok(recoveries.save(r));
    }

    @GetMapping("/recovery/summary")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:recovery:read')")
    public ApiResponse<Map<String, Object>> summary() {
        UUID org = UserPrincipal.current().organizationId();
        if (benefits.needsCurrencyReview(org)) {
            return ApiResponse.ok(Map.of("currencyReview", true, "pendingCount",
                    recoveries.findByOrganizationIdAndStatusIn(org, List.of("PENDING", "PROPOSED", "APPROVED")).size()));
        }
        return ApiResponse.ok(Map.of("unbilled", recoveries.unbilled(org), "recoveredPaid", recoveries.recoveredPaid(org),
                "pendingCount", recoveries.findByOrganizationIdAndStatusIn(org, List.of("PENDING", "PROPOSED", "APPROVED")).size()));
    }

    // ── Verified ROI ────────────────────────────────────────────────────
    @GetMapping("/benefits")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:recovery:read')")
    public ApiResponse<List<BenefitRecord>> benefitsList(@RequestParam(required = false) String status) {
        UUID org = UserPrincipal.current().organizationId();
        return ApiResponse.list(status == null || status.isBlank() ? benefitRecords.findByOrganizationIdOrderByCreatedAtDesc(org, PageRequest.of(0, 200)).getContent()
                : benefitRecords.findByOrganizationIdAndStatus(org, status));
    }

    @PostMapping("/benefits")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<BenefitRecord> propose(@Valid @RequestBody BenefitRequest r) {
        return ApiResponse.ok(benefits.createManual(UserPrincipal.current().organizationId(), r.type().toUpperCase(), r.amount() == null ? BigDecimal.ZERO : r.amount(), r.hoursSaved(), r.description()));
    }

    @PostMapping("/benefits/{id}/decision")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:benefits:verify')) and @usageService.allowed('RECOVERY')")
    public ApiResponse<BenefitRecord> decide(@PathVariable UUID id, @Valid @RequestBody DecisionRequest r) { return ApiResponse.ok(benefits.decide(id, r.verify(), r.reason())); }

    @GetMapping("/benefits/roi")
    public ApiResponse<Map<String, Object>> roi() { return ApiResponse.ok(benefits.roi(UserPrincipal.current().organizationId())); }
}
