package com.revcheck.subscription;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.recovery.entity.BenefitRecord;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscription")
@RequiredArgsConstructor
public class SubscriptionController {
    private final SubscriptionService service;
    private final UsageService usage;

    public record ChangeRequest(@NotBlank String planCode, String billingCycle, String discountCode) {}

    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:subscription:read')")
    public ApiResponse<Map<String, Object>> get() { return ApiResponse.ok(service.view(UserPrincipal.current().organizationId())); }

    @GetMapping("/usage")
    public ApiResponse<Map<String, Object>> usageView() { return ApiResponse.ok(usage.usage(UserPrincipal.current().organizationId())); }

    @PostMapping("/change")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:subscription:write')")
    public ApiResponse<Map<String, Object>> change(@Valid @RequestBody ChangeRequest r) {
        service.changePlan(UserPrincipal.current().organizationId(), r.planCode(), r.billingCycle(), r.discountCode());
        return ApiResponse.ok(service.view(UserPrincipal.current().organizationId()));
    }

    @PostMapping("/cancel")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:subscription:write')")
    public ApiResponse<Map<String, Object>> cancel(@RequestBody Map<String, Boolean> body) {
        service.cancel(UserPrincipal.current().organizationId(), Boolean.TRUE.equals(body.get("atPeriodEnd")));
        return ApiResponse.ok(service.view(UserPrincipal.current().organizationId()));
    }

    /** Development-only simulated payment (provider=DEV). Disabled when revcheck.payments.dev-mode=false. */
    @PostMapping("/billing/{id}/dev-pay")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:subscription:write')")
    public ApiResponse<com.revcheck.subscription.entity.BillingRecord> devPay(@PathVariable UUID id) {
        if (!devMode) throw com.revcheck.common.exception.ApiException.notFound("Resource");
        return ApiResponse.ok(service.devPay(id));
    }

    @org.springframework.beans.factory.annotation.Value("${revcheck.payments.dev-mode:true}")
    private boolean devMode;
}
