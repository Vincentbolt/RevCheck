package com.revcheck.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

/** Issues and validates HS256 JSON Web Tokens (access: 20 minutes, refresh: 30 days). */
@Service
public class JwtService {

    private final SecretKey key;
    private final Duration accessTtl;
    private final Duration refreshTtl;
    private final String issuer;

    public JwtService(@Value("${revcheck.security.jwt-secret}") String secret,
                      @Value("${revcheck.security.access-token-ttl-minutes:20}") long accessMinutes,
                      @Value("${revcheck.security.refresh-token-ttl-days:30}") long refreshDays,
                      @Value("${revcheck.security.issuer:revcheck}") String issuer) {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("revcheck.security.jwt-secret must be at least 32 bytes");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.accessTtl = Duration.ofMinutes(accessMinutes);
        this.refreshTtl = Duration.ofDays(refreshDays);
        this.issuer = issuer;
    }

    public record Tokens(String accessToken, String refreshToken, Instant accessExpiresAt) {}

    public Tokens issue(UUID userId, UUID organizationId, Role role, String sessionId, boolean mfaVerified) {
        Instant now = Instant.now();
        String access = Jwts.builder()
                .subject(userId.toString())
                .issuer(issuer)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(accessTtl)))
                .claim("org", organizationId == null ? null : organizationId.toString())
                .claim("role", role.name())
                .claim("sid", sessionId)
                .claim("mfa", mfaVerified)
                .signWith(key)
                .compact();
        String refresh = Jwts.builder()
                .subject(userId.toString())
                .issuer(issuer + ":refresh")
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(refreshTtl)))
                .claim("sid", sessionId)
                .signWith(key)
                .compact();
        return new Tokens(access, refresh, now.plus(accessTtl));
    }

    public record AccessClaims(UUID userId, UUID organizationId, Role role, UUID sessionId, boolean mfaVerified) {}

    public AccessClaims parseAccess(String token) {
        Claims c = Jwts.parser().verifyWith(key).requireIssuer(issuer).build().parseSignedClaims(token).getPayload();
        return new AccessClaims(
                UUID.fromString(c.getSubject()),
                c.get("org") == null ? null : UUID.fromString(c.get("org").toString()),
                Role.valueOf(c.get("role", String.class)),
                c.get("sid") == null ? null : UUID.fromString(c.get("sid").toString()),
                Boolean.TRUE.equals(c.get("mfa", Boolean.class)));
    }

    public record RefreshClaims(UUID userId, UUID sessionId, String jti) {}

    public RefreshClaims parseRefresh(String token) {
        Claims c = Jwts.parser().verifyWith(key).requireIssuer(issuer + ":refresh").build().parseSignedClaims(token).getPayload();
        if (c.getId() == null || c.get("sid") == null) throw new JwtException("Malformed refresh token");
        return new RefreshClaims(UUID.fromString(c.getSubject()), UUID.fromString(c.get("sid").toString()), c.getId());
    }

    public Duration accessTtl() { return accessTtl; }
}
