package com.revcheck.quotation;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.quotation.entity.Quotation;
import com.revcheck.quotation.entity.QuotationVersion;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/quotations")
@RequiredArgsConstructor
public class QuotationController {
    private final QuotationService service;
    private final QuotationRepository quotations;
    private final com.revcheck.authentication.OrganizationRepository organizations;

    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:read')")
    public ApiResponse<List<Quotation>> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize,
                                             @RequestParam(required = false) String q, @RequestParam(required = false) String status,
                                             @RequestParam(required = false) UUID customerId,
            @RequestParam(required = false) String sortBy, @RequestParam(required = false) String sortDir) {
        UUID org = UserPrincipal.current().organizationId();
        String sort = sortBy != null && java.util.Set.of("number").contains(sortBy) ? sortBy : "createdAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.max(1, Math.min(100, pageSize)), Sort.by(direction, sort, "id"));
        var result = quotations.findAll((root, criteria, cb) -> {
            var conditions = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            conditions.add(cb.equal(root.get("organizationId"), org));
            if (status != null && !status.isBlank()) conditions.add(cb.equal(root.get("status"), status));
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
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:read')")
    public ApiResponse<QuotationService.Detail> get(@PathVariable UUID id) { return ApiResponse.ok(service.detail(id)); }

    @GetMapping("/{id}/versions/{version}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:read')")
    public ApiResponse<QuotationService.Detail> version(@PathVariable UUID id, @PathVariable int version) { return ApiResponse.ok(service.versionDetail(id, version)); }

    @PostMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:write')")
    public ApiResponse<QuotationService.Detail> create(@Valid @RequestBody CreateRequest r) {
        Quotation q = service.create(r.customerId(), r.version());
        return ApiResponse.ok(service.detail(q.getId()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:write')")
    public ApiResponse<QuotationService.Detail> update(@PathVariable UUID id, @Valid @RequestBody QuotationService.VersionInput input) {
        service.updateDraft(id, input);
        return ApiResponse.ok(service.detail(id));
    }

    @PostMapping("/{id}/revise")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:write')")
    public ApiResponse<QuotationService.Detail> revise(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        service.revise(id, body.get("note"));
        return ApiResponse.ok(service.detail(id));
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:write')")
    public ApiResponse<QuotationService.Detail> submit(@PathVariable UUID id) {
        service.submit(id);
        return ApiResponse.ok(service.detail(id));
    }

    @PostMapping("/{id}/send")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:write')")
    public ApiResponse<QuotationService.Detail> send(@PathVariable UUID id) {
        service.send(id);
        return ApiResponse.ok(service.detail(id));
    }

    @PostMapping("/{id}/decide")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:write')")
    public ApiResponse<QuotationService.Detail> decide(@PathVariable UUID id, @RequestBody Map<String, Boolean> body) {
        service.decide(id, Boolean.TRUE.equals(body.get("accepted")));
        return ApiResponse.ok(service.detail(id));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:write')")
    public ApiResponse<QuotationService.Detail> cancel(@PathVariable UUID id) {
        service.cancel(id);
        return ApiResponse.ok(service.detail(id));
    }

    @GetMapping(value = "/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:quotations:read')")
    public ResponseEntity<byte[]> pdf(@PathVariable UUID id) {
        String orgName = organizations.findById(UserPrincipal.current().organizationId()).map(o -> o.getName()).orElse("RevCheck");
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=quotation.pdf").body(service.exportPdf(id, orgName));
    }

    public record CreateRequest(@NotNull UUID customerId, @Valid QuotationService.VersionInput version) {}
}
