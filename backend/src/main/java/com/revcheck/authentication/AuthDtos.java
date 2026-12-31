package com.revcheck.authentication;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.authentication.entity.Organization;
import com.revcheck.security.Role;

import java.util.List;
import java.util.UUID;

public final class AuthDtos {
    private AuthDtos() {}

    public sealed interface RegistrationResult permits AuthResponse, PendingVerification {}
    public record PendingVerification(boolean verificationRequired) implements RegistrationResult {}
    public record AuthResponse(String accessToken, String refreshToken, String accessExpiresAt, MeResponse user) implements RegistrationResult {}

    public record LoginResponse(boolean mfaRequired, String mfaToken, AuthResponse auth) {}

    public record OrgView(UUID id, String name, String slug, String industry, String country, String currency, String timezone,
                          JsonNode settings, java.math.BigDecimal defaultProfitMarginPct, String preferredUom, String onboardingStep,
                          boolean onboardingCompleted, boolean isDemo, String logoKey, String employeeCount, String monthlyOrderVolume,
                          String erpSoftware, String accountingSoftware, String approvalHierarchy) {}

    public record MembershipView(UUID organizationId, String organizationName, String role, boolean isOwner, UUID departmentId, String status) {}

    public record MeResponse(UUID id, String email, String name, String jobTitle, Role role, UUID organizationId,
                             String organizationName, List<String> permissions, boolean emailVerified, boolean mfaEnabled,
                             boolean mustChangePassword, boolean isPlatformAdmin, OrgView organization, List<MembershipView> memberships) {}

    public record SessionView(UUID id, String deviceInfo, String ipAddress, String createdAt, String lastUsedAt, String expiresAt, boolean current) {}

    public static OrgView org(Organization o, boolean completed) {
        return new OrgView(o.getId(), o.getName(), o.getSlug(), o.getIndustry(), o.getCountry(), o.getCurrency(), o.getTimezone(),
                o.getSettings(), o.getDefaultProfitMarginPct(), o.getPreferredUom(), o.getOnboardingStep(), completed, o.isDemo(),
                o.getLogoKey(), o.getEmployeeCount(), o.getMonthlyOrderVolume(), o.getErpSoftware(), o.getAccountingSoftware(), o.getApprovalHierarchy());
    }
}
