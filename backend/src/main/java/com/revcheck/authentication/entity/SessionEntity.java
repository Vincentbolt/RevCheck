package com.revcheck.authentication.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "sessions")
public class SessionEntity extends BaseEntity {
    private UUID userId;
    @Column(name = "refresh_token_hash", nullable = false, unique = true)
    private String refreshTokenHash;
    @Column(name = "organization_id")
    private UUID organizationId;
    @Column(name = "device_info")
    private String deviceInfo;
    @Column(name = "ip_address")
    private String ipAddress;
    @Column(name = "last_used_at", nullable = false)
    private Instant lastUsedAt;
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;
    @Column(name = "revoked_at")
    private Instant revokedAt;

    public boolean isActiveAt(Instant now) { return revokedAt == null && expiresAt.isAfter(now); }
}
