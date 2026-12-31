package com.revcheck.authentication.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "users")
public class User extends BaseEntity {
    @Column(nullable = false)
    private String email;
    @Column(name = "password_hash", nullable = false)
    private String passwordHash;
    @Column(nullable = false)
    private String name;
    @Column(name = "job_title")
    private String jobTitle;
    private String phone;
    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;
    @Column(name = "mfa_enabled", nullable = false)
    private boolean mfaEnabled = false;
    @Column(name = "mfa_secret")
    private String mfaSecret;
    @Column(nullable = false)
    private String status = "ACTIVE";
    @Column(name = "failed_login_count", nullable = false)
    private int failedLoginCount = 0;
    @Column(name = "locked_until")
    private Instant lockedUntil;
    @Column(name = "last_login_at")
    private Instant lastLoginAt;
    @Column(name = "must_change_password", nullable = false)
    private boolean mustChangePassword = false;
    @Column(name = "is_platform_admin", nullable = false)
    private boolean isPlatformAdmin = false;

    public boolean isActive() { return "ACTIVE".equals(status); }
    public boolean isEmailVerified() { return emailVerifiedAt != null; }
}
