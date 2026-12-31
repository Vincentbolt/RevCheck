package com.revcheck.security;

import com.revcheck.authentication.SessionRepository;
import com.revcheck.authentication.AuthenticationEvents;
import com.revcheck.authentication.entity.SessionEntity;
import com.revcheck.common.context.TenantContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import java.util.List;

/**
 * Bearer-token authentication. Resolves the session (revocation-aware), builds the principal,
 * and binds the organization to the tenant context for Hibernate @TenantId filtering.
 */
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwt;
    private final SessionRepository sessions;
    private final AuthenticationEvents authEvents;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            try {
                JwtService.AccessClaims claims = jwt.parseAccess(token);
                SessionEntity session = claims.sessionId() != null ? sessions.findById(claims.sessionId()).orElse(null) : null;
                if (session != null && session.isActiveAt(Instant.now())) {
                    Role role = claims.role();
                    // Platform-admin tokens never carry an organization.
                    UUID org = role == Role.PLATFORM_ADMIN ? null : claims.organizationId();
                    UserPrincipal principal = new UserPrincipal(claims.userId(), org, role, null, null, claims.mfaVerified());
                    // Mutable copy: the role authority is appended below.
                    List<SimpleGrantedAuthority> auth = new java.util.ArrayList<>();
                    principal.authorities().forEach(a -> auth.add(new SimpleGrantedAuthority(a.getAuthority())));
                    if (role != Role.PLATFORM_ADMIN) auth.add(new SimpleGrantedAuthority("ROLE_ORG_MEMBER"));
                    else auth.add(new SimpleGrantedAuthority("ROLE_PLATFORM_ADMIN"));
                    var authentication = new UsernamePasswordAuthenticationToken(principal, token, auth);
                    authentication.setDetails(new org.springframework.security.web.authentication.WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                    if (org != null) TenantContext.set(org);
                    session.setLastUsedAt(Instant.now());
                }
            } catch (Exception ex) {
                SecurityContextHolder.clearContext();
                authEvents.record(null, null, "TOKEN_REJECTED", false, request.getRemoteAddr(), ex.getClass().getSimpleName());
            }
        }
        try {
            chain.doFilter(request, response);
        } finally {
            TenantContext.clear();
            SecurityContextHolder.clearContext();
        }
    }
}
