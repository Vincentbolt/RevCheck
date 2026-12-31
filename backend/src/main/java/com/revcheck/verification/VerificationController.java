package com.revcheck.verification;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.verification.entity.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class VerificationController {
    private final VerificationService verification;
    private final DiscrepancyService discrepancies;
    private final BusinessRuleService rules;
    private final DiscrepancyRepository discrepancyRepository;
    private final DiscrepancyEventRepository events;
    private final com.revcheck.organization.DepartmentRepository departments;

    // ── Verification ─────────────────────────────────────────────────────
    @PostMapping("/orders/{id}/verify")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<VerificationService.Result> verify(@PathVariable UUID id) { return ApiResponse.ok(verification.verify(id)); }

    @GetMapping("/orders/{id}/verification")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:read')")
    public ApiResponse<Map<String, Object>> verification(@PathVariable UUID id) {
        return ApiResponse.ok(Map.of("sessions", verification.sessions(id), "snapshots", verification.snapshots(id), "comparison", verification.comparison(id), "discrepancies", verification.discrepanciesFor(id)));
    }

    @GetMapping("/orders/{id}/comparison")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:read')")
    public ApiResponse<List<Map<String, Object>>> comparison(@PathVariable UUID id) { return ApiResponse.list(verification.comparison(id)); }

    @GetMapping("/orders/{id}/profitability")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:read')")
    public ApiResponse<List<ProfitabilitySnapshot>> profitability(@PathVariable UUID id) { return ApiResponse.list(verification.snapshots(id)); }

    // ── Discrepancies ────────────────────────────────────────────────────
    @GetMapping("/discrepancies/fields")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:discrepancies:read')")
    public ApiResponse<List<String>> fields() {
        return ApiResponse.list(discrepancyRepository.fieldsFor(com.revcheck.security.UserPrincipal.current().organizationId()));
    }

    @GetMapping("/discrepancies")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:discrepancies:read')")
    public ApiResponse<List<Discrepancy>> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize,
                                               @RequestParam(required = false) String status, @RequestParam(required = false) String severity,
                                               @RequestParam(required = false) String category, @RequestParam(required = false) UUID purchaseOrderId,
                                               @RequestParam(required = false) String field, @RequestParam(required = false) String department,
                                               @RequestParam(required = false) Boolean mine, @RequestParam(required = false) String q,
            @RequestParam(required = false) String sortBy, @RequestParam(required = false) String sortDir) {
        UUID org = com.revcheck.security.UserPrincipal.current().organizationId();
        String sort = sortBy != null && java.util.Set.of("number", "severity").contains(sortBy) ? sortBy : "createdAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.max(1, Math.min(100, pageSize)), Sort.by(direction, sort, "id"));
        boolean unassigned = "UNASSIGNED".equalsIgnoreCase(department);
        boolean filterDept = department != null && !department.isBlank() && !unassigned;
        UUID departmentId = filterDept ? departments.findByOrganizationIdOrderByCode(org).stream()
            .filter(d -> department.equalsIgnoreCase(d.getCode()) || department.equalsIgnoreCase(d.getName())
                || department.equalsIgnoreCase(d.getId().toString()))
            .map(d -> d.getId()).findFirst().orElse(null) : null;
        var result = discrepancyRepository.findAll((root, criteria, cb) -> {
            var conditions = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            conditions.add(cb.equal(root.get("organizationId"), org));
            if (field != null && !field.isBlank()) conditions.add(cb.equal(root.get("fieldName"), field));
            if (unassigned) conditions.add(cb.isNull(root.get("departmentId")));
            if (filterDept) conditions.add(departmentId == null ? cb.disjunction() : cb.equal(root.get("departmentId"), departmentId));
            if (severity != null && !severity.isBlank()) conditions.add(cb.equal(root.get("severity"), severity));
            if (category != null && !category.isBlank()) conditions.add(cb.equal(root.get("category"), category));
            if (purchaseOrderId != null) conditions.add(cb.equal(root.get("purchaseOrderId"), purchaseOrderId));
            if (Boolean.TRUE.equals(mine)) {
                conditions.add(cb.equal(root.get("assignedTo"), com.revcheck.security.UserPrincipal.current().userId()));
                conditions.add(root.get("status").in("OPEN","ASSIGNED","IN_REVIEW","CLARIFICATION_REQUESTED","ESCALATED"));
            } else if (status != null && !status.isBlank()) conditions.add(cb.equal(root.get("status"), status));
            if (q != null && !q.isBlank()) {
                String term = q.trim().toLowerCase(java.util.Locale.ROOT);
                conditions.add(cb.or(cb.gt(cb.locate(cb.lower(root.get("number")), term), 0),
                    cb.gt(cb.locate(cb.lower(root.get("title")), term), 0)));
            }
            return cb.and(conditions.toArray(jakarta.persistence.criteria.Predicate[]::new));
        }, p);
        return ApiResponse.ok(result.getContent(), new ApiResponse.Meta(result.getNumber()+1, result.getSize(), result.getTotalElements(), result.getTotalPages()));
    }

    @GetMapping("/discrepancies/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:discrepancies:read')")
    public ApiResponse<Map<String, Object>> get(@PathVariable UUID id) {
        Discrepancy d = discrepancyRepository.findById(id).orElseThrow(() -> com.revcheck.common.exception.ApiException.notFound("Discrepancy"));
        return ApiResponse.ok(Map.of("discrepancy", d, "events", events.findByDiscrepancyIdOrderByCreatedAtAsc(id)));
    }

    @PostMapping("/discrepancies/{id}/assign")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:discrepancies:write')")
    public ApiResponse<Discrepancy> assign(@PathVariable UUID id, @RequestBody Map<String, String> body) { return ApiResponse.ok(discrepancies.assign(id, body.get("userId") == null ? null : UUID.fromString(body.get("userId")), body.get("comment"))); }

    @PostMapping("/discrepancies/{id}/decision")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:discrepancies:write')")
    public ApiResponse<Discrepancy> decide(@PathVariable UUID id, @Valid @RequestBody DiscrepancyService.Decision d) { return ApiResponse.ok(discrepancies.decide(id, d)); }

    @PostMapping("/discrepancies/{id}/resolve")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:discrepancies:write')")
    public ApiResponse<Discrepancy> resolve(@PathVariable UUID id, @Valid @RequestBody DiscrepancyService.Resolution r) { return ApiResponse.ok(discrepancies.resolve(id, r)); }

    @PostMapping("/discrepancies/{id}/escalate")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:discrepancies:write')")
    public ApiResponse<Discrepancy> escalate(@PathVariable UUID id) { return ApiResponse.ok(discrepancies.escalate(id)); }

    @PostMapping("/discrepancies/{id}/comments")
    public ApiResponse<Void> comment(@PathVariable UUID id, @RequestBody Map<String, String> body) { discrepancies.comment(id, body.get("comment")); return ApiResponse.ok(null); }

    @PostMapping("/discrepancies/{id}/clarification-email")
    public ApiResponse<Map<String, String>> clarification(@PathVariable UUID id) { return ApiResponse.ok(discrepancies.clarificationEmail(id)); }

    // ── Business rules ───────────────────────────────────────────────────
    @GetMapping("/business-rules")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:rules:read')")
    public ApiResponse<List<BusinessRule>> rulesList() { return ApiResponse.list(rules.list()); }

    @PutMapping("/business-rules/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:rules:write')")
    public ApiResponse<BusinessRule> updateRule(@PathVariable UUID id, @Valid @RequestBody BusinessRuleService.RuleRequest r) { return ApiResponse.ok(rules.update(id, r)); }

    @PostMapping("/business-rules/{id}/toggle")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:rules:write')")
    public ApiResponse<BusinessRule> toggle(@PathVariable UUID id, @RequestBody Map<String, Boolean> body) { return ApiResponse.ok(rules.toggle(id, Boolean.TRUE.equals(body.get("active")))); }

    @PostMapping("/business-rules/industry-template/{industry}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:rules:write')")
    public ApiResponse<List<BusinessRule>> applyTemplate(@PathVariable String industry) { return ApiResponse.list(rules.applyIndustryTemplate(industry)); }

    @GetMapping("/business-rules/defaults")
    public ApiResponse<List<BusinessRuleService.RuleRequest>> defaults() { return ApiResponse.list(rules.templates()); }
}
