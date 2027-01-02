package com.revcheck.changes;

import com.revcheck.changes.entity.ChangeRequest;
import com.revcheck.common.api.ApiResponse;
import com.revcheck.security.UserPrincipal;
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
@RequestMapping("/api/v1/change-requests")
@RequiredArgsConstructor
public class ChangeRequestController {
    private final ChangeRequestService service;
    private final ChangeRequestRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:changes:read')")
    public ApiResponse<List<ChangeRequest>> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize, @RequestParam(required = false) String status, @RequestParam(required = false) UUID purchaseOrderId, @RequestParam(required = false) String q,
            @RequestParam(required = false) String sortBy, @RequestParam(required = false) String sortDir) {
        UUID org = UserPrincipal.current().organizationId();
        String sort = sortBy != null && java.util.Set.of("number", "title").contains(sortBy) ? sortBy : "createdAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.max(1, Math.min(100, pageSize)), Sort.by(direction, sort, "id"));
        var result = repository.findAll((root, criteria, cb) -> {
            var conditions = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            conditions.add(cb.equal(root.get("organizationId"), org));
            if (status != null && !status.isBlank()) conditions.add(cb.equal(root.get("status"), status));
            if (purchaseOrderId != null) conditions.add(cb.equal(root.get("purchaseOrderId"), purchaseOrderId));
            if (q != null && !q.isBlank()) {
                String term = q.trim().toLowerCase(java.util.Locale.ROOT);
                conditions.add(cb.or(cb.gt(cb.locate(cb.lower(root.get("title")), term), 0),
                    cb.gt(cb.locate(cb.lower(root.get("number")), term), 0)));
            }
            return cb.and(conditions.toArray(jakarta.persistence.criteria.Predicate[]::new));
        }, p);
        return ApiResponse.ok(result.getContent(), new ApiResponse.Meta(result.getNumber()+1, result.getSize(), result.getTotalElements(), result.getTotalPages()));
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:changes:read')")
    public ApiResponse<Map<String, Object>> summary() {
        UUID org = UserPrincipal.current().organizationId();
        return ApiResponse.ok(Map.of("pending", repository.countByOrganizationIdAndStatusIn(org, ChangeRequest.OPEN_STATUSES.subList(0, 5)),
                "approvedUnbilled", repository.approvedUnbilled(org), "total", repository.count()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:changes:read')")
    public ApiResponse<ChangeRequestService.Detail> get(@PathVariable UUID id) { return ApiResponse.ok(service.detail(id)); }

    @PostMapping
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:changes:write')) and @usageService.allowed('CHANGE_MANAGEMENT')")
    public ApiResponse<ChangeRequest> create(@Valid @RequestBody ChangeRequestService.CreateRequest r) { return ApiResponse.ok(service.create(r)); }

    @PostMapping("/{id}/cost")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:changes:write')) and @usageService.allowed('CHANGE_MANAGEMENT')")
    public ApiResponse<ChangeRequest> cost(@PathVariable UUID id, @Valid @RequestBody ChangeRequestService.Costing c) { return ApiResponse.ok(service.cost(id, c)); }

    @PostMapping("/{id}/transition")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:changes:write')) and @usageService.allowed('CHANGE_MANAGEMENT')")
    public ApiResponse<ChangeRequest> transition(@PathVariable UUID id, @RequestBody Map<String, String> body) { return ApiResponse.ok(service.transition(id, body.get("to"), body.get("note"))); }

    @PostMapping("/{id}/customer-decision")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:changes:approve')) and @usageService.allowed('CHANGE_MANAGEMENT')")
    public ApiResponse<ChangeRequest> decide(@PathVariable UUID id, @Valid @RequestBody ChangeRequestService.Decision d) { return ApiResponse.ok(service.customerDecision(id, d)); }
}
