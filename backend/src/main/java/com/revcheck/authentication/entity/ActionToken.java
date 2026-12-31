package com.revcheck.authentication.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** Single-use tokens for email verification, password reset and email change. */
@Getter
@Setter
@Entity
@Table(name = "action_tokens")
public class ActionToken extends BaseEntity {
    private java.util.UUID userId;
    private String email;
    private String purpose; // VERIFY_EMAIL, RESET_PASSWORD
    private String tokenHash;
    private Instant expiresAt;
    private Instant usedAt;

    public boolean isValidAt(Instant now) { return usedAt == null && expiresAt.isAfter(now); }
}
