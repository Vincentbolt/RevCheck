package com.revcheck.orders.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.util.UUID;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** A customer purchase order received by the manufacturer (the document RevCheck verifies against the quotation). */
@Getter
@Setter
@Entity
@Table(name = "purchase_orders")
public class PurchaseOrder extends TenantEntity {
    @Column(name = "customer_id", nullable = false)
    private UUID customerId;
    private String number;
    @Column(name = "revision_label", nullable = false)
    private String revisionLabel = "ORIGINAL";
    @Column(name = "parent_order_id")
    private UUID parentOrderId;
    @Column(name = "quotation_id")
    private UUID quotationId;
    @Column(name = "agreed_version")
    private Integer agreedVersion;
    @Column(nullable = false)
    private String status = "RECEIVED"; // RECEIVED, UNDER_VERIFICATION, VERIFIED, APPROVED, REJECTED, IN_PRODUCTION, COMPLETED, CANCELLED
    @Column(nullable = false)
    private String currency = "INR";
    @Column(name = "order_date")
    private LocalDate orderDate;
    @Column(name = "payment_terms_days")
    private Integer paymentTermsDays;
    @Column(name = "delivery_date")
    private LocalDate deliveryDate;
    @Column(name = "delivery_days")
    private Integer deliveryDays;
    @Column(name = "delivery_location")
    private String deliveryLocation;
    private String incoterms;
    @Column(name = "freight_responsibility")
    private String freightResponsibility;
    @Column(name = "packaging_instructions", length = 300)
    private String packagingInstructions;
    @Column(name = "requires_partial_shipment", nullable = false)
    private boolean requiresPartialShipment = false;
    @Column(columnDefinition = "text")
    private String notes;
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;
    @Column(name = "discount_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal discountPct = BigDecimal.ZERO;
    @Column(name = "tax_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal taxPct = BigDecimal.ZERO;
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal total = BigDecimal.ZERO;
    @Column(name = "production_status", nullable = false)
    private String productionStatus = "NOT_STARTED";
    @Column(name = "production_started_at")
    private Instant productionStartedAt;
    @Column(name = "production_progress_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal productionProgressPct = BigDecimal.ZERO;
    @Column(name = "is_duplicate", nullable = false)
    private boolean isDuplicate = false;
    @Column(name = "duplicate_of_id")
    private UUID duplicateOfId;
    @Column(name = "risk_level")
    private String riskLevel;
    @Column(name = "verification_status", nullable = false)
    private String verificationStatus = "PENDING";
    @Column(name = "received_at", nullable = false)
    private Instant receivedAt = Instant.now();
    @Column(name = "source_document_id")
    private UUID sourceDocumentId;
    @Column(name = "created_by")
    private UUID createdBy;
    @Version
    private Long version;

    @Transient
    public boolean isRevision() { return parentOrderId != null || !"ORIGINAL".equals(revisionLabel); }
}
