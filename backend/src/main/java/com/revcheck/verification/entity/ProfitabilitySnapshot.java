package com.revcheck.verification.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "profitability_snapshots")
public class ProfitabilitySnapshot extends TenantEntity {
    @Column(name = "purchase_order_id", nullable = false)
    private UUID purchaseOrderId;
    @Column(name = "snapshot_type", nullable = false)
    private String snapshotType; // ORIGINAL, CURRENT, ACTUAL
    @Column(nullable = false)
    private String currency = "INR";
    @Column(name = "quoted_revenue", nullable = false, precision = 18, scale = 2)
    private BigDecimal quotedRevenue = BigDecimal.ZERO;
    @Column(name = "revised_revenue", nullable = false, precision = 18, scale = 2)
    private BigDecimal revisedRevenue = BigDecimal.ZERO;
    @Column(name = "expected_cost_original", nullable = false, precision = 18, scale = 2)
    private BigDecimal expectedCostOriginal = BigDecimal.ZERO;
    @Column(name = "expected_cost_current", nullable = false, precision = 18, scale = 2)
    private BigDecimal expectedCostCurrent = BigDecimal.ZERO;
    @Column(name = "gross_profit_original", nullable = false, precision = 18, scale = 2)
    private BigDecimal grossProfitOriginal = BigDecimal.ZERO;
    @Column(name = "gross_profit_current", nullable = false, precision = 18, scale = 2)
    private BigDecimal grossProfitCurrent = BigDecimal.ZERO;
    @Column(name = "margin_original_pct", nullable = false, precision = 10, scale = 4)
    private BigDecimal marginOriginalPct = BigDecimal.ZERO;
    @Column(name = "margin_current_pct", nullable = false, precision = 10, scale = 4)
    private BigDecimal marginCurrentPct = BigDecimal.ZERO;
    @Column(name = "margin_deterioration_pts", nullable = false, precision = 10, scale = 4)
    private BigDecimal marginDeteriorationPts = BigDecimal.ZERO;
    @Column(name = "recoverable_charges", nullable = false, precision = 18, scale = 2)
    private BigDecimal recoverableCharges = BigDecimal.ZERO;
    @Column(name = "approved_corrections", nullable = false, precision = 18, scale = 2)
    private BigDecimal approvedCorrections = BigDecimal.ZERO;
    @Column(name = "realized_improvements", nullable = false, precision = 18, scale = 2)
    private BigDecimal realizedImprovements = BigDecimal.ZERO;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private JsonNode inputs;
}
