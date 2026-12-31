package com.revcheck.changes.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.util.UUID;
import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "change_requests")
public class ChangeRequest extends TenantEntity {
    private String number;
    @Column(name = "purchase_order_id", nullable = false)
    private UUID purchaseOrderId;
    @Column(name = "customer_id", nullable = false)
    private UUID customerId;
    private String title;
    @Column(columnDefinition = "text")
    private String description;
    @Column(nullable = false)
    private String source = "MANUAL"; // MANUAL, CUSTOMER_EMAIL, REVISED_PO, DOCUMENT
    @Column(name = "source_document_id")
    private UUID sourceDocumentId;
    @Column(nullable = false)
    private String status = "DETECTED";
    @Column(name = "additional_cost", nullable = false, precision = 18, scale = 2)
    private BigDecimal additionalCost = BigDecimal.ZERO;
    @Column(name = "proposed_price", nullable = false, precision = 18, scale = 2)
    private BigDecimal proposedPrice = BigDecimal.ZERO;
    @Column(name = "approved_price", precision = 18, scale = 2)
    private BigDecimal approvedPrice;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(name = "production_status_at_request")
    private String productionStatusAtRequest;
    @Column(name = "production_progress_at_request", nullable = false, precision = 5, scale = 2)
    private BigDecimal productionProgressAtRequest = BigDecimal.ZERO;
    @Column(name = "requires_revised_quotation", nullable = false)
    private boolean requiresRevisedQuotation = true;
    @Column(name = "affected_items", length = 1000)
    private String affectedItems;
    @Column(name = "customer_message", columnDefinition = "text")
    private String customerMessage;
    @Column(name = "customer_response", length = 1000)
    private String customerResponse;
    @Column(name = "customer_responded_at")
    private Instant customerRespondedAt;
    @Column(name = "implemented_at")
    private Instant implementedAt;
    @Column(name = "invoice_id")
    private UUID invoiceId;
    @Column(name = "created_by")
    private UUID createdBy;
    @Version
    private Long version;

    public static final java.util.List<String> OPEN_STATUSES = java.util.List.of("DETECTED", "UNDER_REVIEW", "COSTING_REQUIRED", "PENDING_INTERNAL_APPROVAL", "CUSTOMER_APPROVAL_PENDING", "APPROVED", "IMPLEMENTED", "INVOICED", "PARTIALLY_PAID");
}
