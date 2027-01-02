package com.revcheck.organization.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "invitations")
public class Invitation extends TenantEntity {
    private String email;
    private String role;
    private java.util.UUID departmentId;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private String tokenHash;
    private Instant expiresAt;
    private Instant acceptedAt;
    private java.util.UUID invitedBy;
}
