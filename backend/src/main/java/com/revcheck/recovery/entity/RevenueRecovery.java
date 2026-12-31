package com.revcheck.recovery.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Tracks money that should be recovered: additional charges, price corrections and unbilled work, until invoiced, paid or waived. */
@Getter
@Setter
@Entity
@Table(name = "revenue_recoveries")
public class RevenueRecovery extends TenantEntity {
    @Column(name = "purchase_order_id", nullable = false)
    private UUID purchaseOrderId;
    @Column(name = "change_request_id")
    private UUID changeRequestId;
    @Column(name = "discrepancy_id")
    private UUID discrepancyId;
    @Column(name = "invoice_id")
    private UUID invoiceId;
    @Column(name = "invoice_item_id")
    private UUID invoiceItemId;
    @Column(nullable = false)
    private String type; // ADDITIONAL_CHARGE, PRICE_CORRECTION, UNBILLED_WORK
    @Column(nullable = false)
    private String description;
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(nullable = false)
    private String status = "PENDING"; // PENDING, PROPOSED, APPROVED, INVOICED, PARTIALLY_PAID, PAID, WAIVED, WRITTEN_OFF
    @Column(name = "invoiced_at")
    private Instant invoicedAt;
    @Column(name = "paid_at")
    private Instant paidAt;
    @Column(name = "waived_at")
    private Instant waivedAt;
}
