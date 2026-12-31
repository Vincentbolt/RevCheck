package com.revcheck.verification.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "verification_sessions")
public class VerificationSession extends TenantEntity {
    @Column(name = "purchase_order_id", nullable = false)
    private UUID purchaseOrderId;
    @Column(name = "quotation_version_id")
    private UUID quotationVersionId;
    @Column(nullable = false)
    private String mode = "MANUAL";
    @Column(nullable = false)
    private String status = "PENDING";
    @Column(name = "lines_compared", nullable = false)
    private int linesCompared = 0;
    @Column(name = "fields_compared", nullable = false)
    private int fieldsCompared = 0;
    @Column(name = "discrepancies_found", nullable = false)
    private int discrepanciesFound = 0;
    @Column(name = "critical_count", nullable = false)
    private int criticalCount = 0;
    @Column(name = "total_financial_impact", nullable = false, precision = 18, scale = 2)
    private BigDecimal totalFinancialImpact = BigDecimal.ZERO;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private JsonNode summary;
    @Column(name = "started_at")
    private Instant startedAt;
    @Column(name = "completed_at")
    private Instant completedAt;
    @Column(name = "created_by")
    private UUID createdBy;
}
