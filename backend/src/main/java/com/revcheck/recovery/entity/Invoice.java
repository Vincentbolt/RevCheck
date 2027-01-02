package com.revcheck.recovery.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "invoices")
public class Invoice extends TenantEntity {
    @Column(name = "customer_id", nullable = false)
    private UUID customerId;
    @Column(name = "purchase_order_id")
    private UUID purchaseOrderId;
    private String number;
    @Column(name = "import_source")
    private String importSource;
    @Column(nullable = false)
    private String status = "ISSUED"; // DRAFT, ISSUED, PARTIALLY_PAID, PAID, OVERDUE, CANCELLED
    @Column(nullable = false)
    private String currency = "INR";
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;
    @Column(name = "tax_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal taxAmount = BigDecimal.ZERO;
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal total = BigDecimal.ZERO;
    @Column(name = "paid_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;
    @Column(name = "issued_at")
    private LocalDate issuedAt;
    @Column(name = "due_date")
    private LocalDate dueDate;
    @Column(name = "source_document_id")
    private UUID sourceDocumentId;

    @Column(name="credited_amount",nullable=false,precision=18,scale=2)
    private BigDecimal creditedAmount = BigDecimal.ZERO;

    @com.fasterxml.jackson.annotation.JsonProperty("balance")
    public BigDecimal balance() { return total.subtract(paidAmount).subtract(creditedAmount); }
}
