package com.revcheck.customer.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Customer-specific pricing: quantity breaks, agreed discounts, payment terms. */
@Getter
@Setter
@Entity
@Table(name = "pricing_agreements")
public class PricingAgreement extends TenantEntity {
    @Column(name = "customer_id", nullable = false)
    private UUID customerId;
    @Column(name = "product_id")
    private UUID productId;
    @Column(name = "agreement_number")
    private String agreementNumber;
    @Column(nullable = false)
    private BigDecimal price;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(name = "min_qty", nullable = false)
    private BigDecimal minQty = BigDecimal.ONE;
    @Column(name = "max_qty")
    private BigDecimal maxQty;
    @Column(name = "discount_pct", nullable = false)
    private BigDecimal discountPct = BigDecimal.ZERO;
    @Column(name = "payment_terms_days")
    private Integer paymentTermsDays;
    @Column(name = "valid_from")
    private LocalDate validFrom;
    @Column(name = "valid_to")
    private LocalDate validTo;
    @Column(columnDefinition = "text")
    private String notes;
}
