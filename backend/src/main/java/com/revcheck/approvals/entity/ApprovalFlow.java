package com.revcheck.approvals.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "approval_flows")
public class ApprovalFlow extends TenantEntity {
    @Column(name = "entity_type", nullable = false)
    private String entityType;
    @Column(name = "entity_id", nullable = false)
    private UUID entityId;
    @Column(name = "entity_label")
    private String entityLabel;
    @Column(nullable = false)
    private BigDecimal amount = BigDecimal.ZERO;
    @Column(name = "policy_id")
    private UUID policyId;
    @Column(nullable = false)
    private String status = "PENDING";
    @Column(name = "current_step", nullable = false)
    private int currentStep = 0;
    @Column(name = "created_by")
    private UUID createdBy;
    @Column(name = "completed_at")
    private Instant completedAt;
}
