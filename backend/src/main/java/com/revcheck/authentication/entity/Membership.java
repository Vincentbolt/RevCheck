package com.revcheck.authentication.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** A user can belong to several organizations; each membership carries one role. */
@Getter
@Setter
@Entity
@Table(name = "organization_memberships")
public class Membership extends BaseEntity {
    private String role;
    private Boolean isOwner = false;
    private String status = "ACTIVE";
    private java.util.UUID organizationId;
    private java.util.UUID userId;
    private java.util.UUID departmentId;
    private java.util.UUID invitedBy;

    public boolean isActive() { return "ACTIVE".equals(status); }
    public Instant joinedAt() { return getCreatedAt(); }
}
