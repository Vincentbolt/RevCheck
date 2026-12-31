package com.revcheck.recovery.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "invoice_items")
public class InvoiceItem extends BaseEntity {
    @Column(name = "invoice_id", nullable = false)
    private UUID invoiceId;
    @Column(nullable = false)
    private String description;
    @Column(nullable = false, precision = 18, scale = 4)
    private BigDecimal quantity = BigDecimal.ONE;
    @Column(name = "unit_price", nullable = false, precision = 18, scale = 4)
    private BigDecimal unitPrice = BigDecimal.ZERO;
    @Column(name = "line_total", nullable = false, precision = 18, scale = 2)
    private BigDecimal lineTotal = BigDecimal.ZERO;
    @Column(name = "change_request_id")
    private UUID changeRequestId;
    @Column(name = "purchase_order_line_id")
    private UUID purchaseOrderLineId;
    @Column(name = "verification_status", nullable = false)
    private String verificationStatus = "PENDING"; // PENDING, MATCHED, MISSING_FROM_INVOICE, UNEXPECTED_ON_INVOICE
    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;
}
