package com.revcheck.recovery.entity;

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
@Table(name = "payments")
public class Payment extends TenantEntity {
    @Column(name = "invoice_id", nullable = false)
    private UUID invoiceId;
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(name = "paid_at", nullable = false)
    private Instant paidAt = Instant.now();
    private String method;
    private String reference;
    @Column(name="request_id")
    private UUID requestId;
}
