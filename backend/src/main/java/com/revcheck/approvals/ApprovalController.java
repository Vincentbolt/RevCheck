package com.revcheck.approvals;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.approvals.entity.ApprovalPolicy;
import com.revcheck.approvals.entity.Delegation;
import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/approvals")
@RequiredArgsConstructor
public class ApprovalController {
    private final ApprovalService service;
    private final DelegationRepository delegations;
    private final com.revcheck.authentication.UserRepository users;

    public record PolicyRequest(@NotBlank String name, @NotBlank String entityType, String conditionField, String conditionOp,
                                BigDecimal conditionValue, String conditionText, @NotNull JsonNode steps, Boolean isActive) {}
    public record DecideRequest(@NotNull Boolean approve, String comment) {}
    public record DelegationRequest(@NotNull UUID toUserId, @NotNull Instant startAt, @NotNull Instant endAt) {}

    @GetMapping("/tasks")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:approvals:read')")
    public ApiResponse<List<ApprovalService.TaskView>> tasks(@RequestParam(required = false) String status) {
        return ApiResponse.list(service.myTasks(status));
    }

    @GetMapping("/flows")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:approvals:read')")
    public ApiResponse<List<ApprovalService.FlowView>> flows(@RequestParam(required = false) String status) {
        return ApiResponse.list(service.flows(status));
    }

    @GetMapping("/flows/entity")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:approvals:read')")
    public ApiResponse<List<ApprovalService.FlowView>> flowsFor(@RequestParam String entityType, @RequestParam UUID entityId) {
        return ApiResponse.list(service.flowsFor(entityType, entityId).stream().map(f -> service.flows(null).stream().filter(v -> v.id().equals(f.getId())).findFirst().orElse(null)).filter(java.util.Objects::nonNull).toList());
    }

    @PostMapping("/tasks/{id}/decide")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:approvals:decide')")
    public ApiResponse<ApprovalService.FlowView> decide(@PathVariable UUID id, @Valid @RequestBody DecideRequest req) {
        var flow = service.decide(id, req.approve(), req.comment());
        return ApiResponse.ok(service.flows(null).stream().filter(v -> v.id().equals(flow.getId())).findFirst().orElseThrow());
    }

    @PostMapping("/tasks/{id}/reassign")
    public ApiResponse<Void> reassign(@PathVariable UUID id, @RequestParam UUID userId) {
        service.reassign(id, userId);
        return ApiResponse.ok(null);
    }

    @PostMapping("/flows/{id}/comments")
    public ApiResponse<Void> comment(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        service.addComment(id, body.get("comment"));
        return ApiResponse.ok(null);
    }

    @GetMapping("/policies")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:approvals:read')")
    public ApiResponse<List<ApprovalPolicy>> policies() { return ApiResponse.list(service.policies()); }

    @PostMapping("/policies")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:rules:write')) and @usageService.allowed('APPROVALS')")
    public ApiResponse<ApprovalPolicy> createPolicy(@Valid @RequestBody PolicyRequest r) {
        ApprovalPolicy p = new ApprovalPolicy();
        apply(p, r);
        return ApiResponse.ok(service.savePolicy(p));
    }

    @PutMapping("/policies/{id}")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:rules:write')) and @usageService.allowed('APPROVALS')")
    public ApiResponse<ApprovalPolicy> updatePolicy(@PathVariable UUID id, @Valid @RequestBody PolicyRequest r) {
        ApprovalPolicy p = service.policies().stream().filter(x -> x.getId().equals(id)).findFirst().orElseThrow(() -> ApiException.notFound("Approval policy"));
        apply(p, r);
        return ApiResponse.ok(service.savePolicy(p));
    }

    @DeleteMapping("/policies/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:rules:write')")
    public ApiResponse<Void> deletePolicy(@PathVariable UUID id) {
        service.deletePolicy(id);
        return ApiResponse.ok(null);
    }

    @GetMapping("/delegations")
    public ApiResponse<List<Map<String, Object>>> delegations() {
        UUID me = UserPrincipal.current().userId();
        return ApiResponse.list(delegations.findByOrganizationIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId()).stream()
                .filter(d -> d.getFromUserId().equals(me))
                .map(d -> Map.<String, Object>of("id", d.getId(), "toUserId", d.getToUserId(),
                        "toName", users.findById(d.getToUserId()).map(u -> u.getName()).orElse("—"),
                        "startAt", d.getStartAt().toString(), "endAt", d.getEndAt().toString())).toList());
    }

    @PostMapping("/delegations")
    @Transactional
    public ApiResponse<Delegation> delegate(@Valid @RequestBody DelegationRequest r) {
        Delegation d = new Delegation();
        d.setFromUserId(UserPrincipal.current().userId());
        d.setToUserId(r.toUserId());
        d.setStartAt(r.startAt());
        d.setEndAt(r.endAt());
        if (!r.endAt().isAfter(r.startAt())) throw ApiException.badRequest("Delegation end must be after its start.");
        return ApiResponse.ok(delegations.save(d));
    }

    @DeleteMapping("/delegations/{id}")
    public ApiResponse<Void> removeDelegation(@PathVariable UUID id) {
        Delegation d = delegations.findById(id).orElseThrow(() -> ApiException.notFound("Delegation"));
        if (!d.getFromUserId().equals(UserPrincipal.current().userId())) throw ApiException.forbidden("Not your delegation.");
        delegations.delete(d);
        return ApiResponse.ok(null);
    }

    private void apply(ApprovalPolicy p, PolicyRequest r) {
        p.setName(r.name().trim());
        p.setEntityType(r.entityType().toUpperCase());
        p.setConditionField(r.conditionField());
        p.setConditionOp(r.conditionOp() == null ? "GTE" : r.conditionOp().toUpperCase());
        p.setConditionValue(r.conditionValue());
        p.setConditionText(r.conditionText());
        p.setSteps(r.steps());
        p.setActive(r.isActive() == null || r.isActive());
    }
}
