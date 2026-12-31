package com.revcheck.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Authenticated principal placed in the SecurityContext by the JWT filter.
 * Authorities are exposed as "perm:<code>" so controllers can use @PreAuthorize("hasAuthority('perm:orders:write')").
 */
public record UserPrincipal(UUID userId, UUID organizationId, Role role, String email, String name, boolean mfaVerified) {

    public boolean isPlatformAdmin() {
        return role == Role.PLATFORM_ADMIN;
    }

    public boolean has(String permission) {
        return role.has(permission);
    }

    public Collection<? extends GrantedAuthority> authorities() {
        Set<String> perms = role.permissions();
        if (perms.contains(Role.ALL)) return List.of(new SimpleGrantedAuthority("perm:*"));
        return perms.stream().map(p -> new SimpleGrantedAuthority("perm:" + p)).toList();
    }

    public static UserPrincipal current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UserPrincipal p) return p;
        // Publicly permitted auth endpoints reach this point without a valid token: answer 401, not 500.
        throw new com.revcheck.common.exception.ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Please sign in to continue.");
    }

    public static UserPrincipal currentOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof UserPrincipal p ? p : null;
    }

    public UUID tenantOrPlatform() {
        return organizationId != null ? organizationId : UUID.fromString(com.revcheck.common.entity.TenantEntity.PLATFORM_TENANT);
    }
}
