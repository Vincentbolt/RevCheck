package com.revcheck.verification.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import jakarta.persistence.Version;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.util.UUID;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "discrepancies")
public class Discrepancy extends TenantEntity {
    private String number;
    @Column(name = "purchase_order_id", nullable = false)
    private UUID purchaseOrderId;
    @Column(name = "verification_session_id")
    private UUID verificationSessionId;
    @Column(name = "quotation_line_id")
    private UUID quotationLineId;
    @Column(name = "purchase_order_line_id")
    private UUID purchaseOrderLineId;
    @Column(name = "customer_id")
    private UUID customerId;
    @Column(name = "product_id")
    private UUID productId;
    @Column(nullable = false)
    private String category; // COMMERCIAL, TECHNICAL, OPERATIONAL
    @Column(name = "field_name", nullable = false)
    private String fieldName;
    @Column(nullable = false)
    private String title;
    @Column(columnDefinition = "text")
    private String description;
    @Column(name = "expected_value", length = 500)
    private String expectedValue;
    @Column(name = "received_value", length = 500)
    private String receivedValue;
    @Column(name = "difference_value", precision = 18, scale = 4)
    private BigDecimal differenceValue;
    @Column(name = "financial_impact", nullable = false, precision = 18, scale = 2)
    private BigDecimal financialImpact = BigDecimal.ZERO;
    @Column(name = "impact_type", nullable = false)
    private String impactType = "REQUIRES_CONFIRMATION"; // CALCULATED, ESTIMATED, REQUIRES_CONFIRMATION, DERIVED
    @Column(nullable = false)
    private String severity = "MEDIUM"; // CRITICAL, HIGH, MEDIUM, LOW, INFORMATION
    @Column(nullable = false)
    private String status = "OPEN"; // OPEN, ASSIGNED, IN_REVIEW, CLARIFICATION_REQUESTED, ACCEPTED, REJECTED, RESOLVED, ESCALATED, SUPERSEDED
    @Column(nullable = false, precision = 5, scale = 4)
    private BigDecimal confidence = BigDecimal.ZERO;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private JsonNode evidence;
    @Column(name = "recommended_action", length = 500)
    private String recommendedAction;
    @Column(name = "rule_code")
    private String ruleCode;
    @Column(name = "department_id")
    private UUID departmentId;
    @Column(name = "assigned_to")
    private UUID assignedTo;
    @Column(name = "due_date")
    private LocalDate dueDate;
    @Column(name = "resolution_note", length = 1000)
    private String resolutionNote;
    @Column(name = "resolved_at")
    private Instant resolvedAt;
    @Column(name = "resolved_by")
    private UUID resolvedBy;
    @Version
    private Long version;
}
