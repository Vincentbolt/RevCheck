package com.revcheck.subscription.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** SaaS subscription invoice owed by the customer to RevCheck (never mixed with manufacturing invoices). */
@Getter
@Setter
@Entity
@Table(name = "billing_records")
public class BillingRecord extends TenantEntity {
    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "checkout_url")
    private String checkoutUrl;
    @Column(name = "enforce_terms", nullable = false)
    private boolean enforceTerms = true;
    @Column(name = "subscription_id")
    private UUID subscriptionId;
    @Column(nullable = false)
    private String type; // SUBSCRIPTION, USAGE, CREDIT
    @Column(name = "invoice_number", nullable = false)
    private String invoiceNumber;
    private String description;
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(nullable = false)
    private String status = "PENDING"; // PENDING, PAID, FAILED, VOID
    @Column(name = "period_start")
    private LocalDate periodStart;
    @Column(name = "period_end")
    private LocalDate periodEnd;
    @Column(name = "due_date")
    private LocalDate dueDate;
    @Column(name = "paid_at")
    private Instant paidAt;
}
