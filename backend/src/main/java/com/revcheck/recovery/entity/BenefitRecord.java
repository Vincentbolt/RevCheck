package com.revcheck.recovery.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Verified ROI ledger entry. Only records a finance manager has VERIFIED count toward RevCheck's ROI. */
@Getter
@Setter
@Entity
@Table(name = "benefit_records")
public class BenefitRecord extends TenantEntity {
    @Column(nullable = false)
    private String type; // REVENUE_RECOVERED, PROFIT_PROTECTED, COST_AVOIDED, HOURS_SAVED
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount = BigDecimal.ZERO;
    @Column(name = "hours_saved", nullable = false, precision = 8, scale = 2)
    private BigDecimal hoursSaved = BigDecimal.ZERO;
    @Column(name = "source_type")
    private String sourceType;
    @Column(name = "source_id")
    private UUID sourceId;
    private String description;
    @Column(nullable = false)
    private String status = "PENDING_VERIFICATION"; // PENDING_VERIFICATION, VERIFIED, REJECTED
    @Column(name = "verified_by")
    private UUID verifiedBy;
    @Column(name = "verified_at")
    private Instant verifiedAt;
    @Column(name = "rejection_reason", length = 300)
    private String rejectionReason;
    @Column(name = "evidence_ref", length = 120)
    private String evidenceRef;
}
