package com.revcheck.quotation.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "quotation_versions")
public class QuotationVersion extends BaseEntity {
    @Column(name = "quotation_id", nullable = false)
    private UUID quotationId;
    private int version;
    @Column(nullable = false)
    private String status = "DRAFT";
    @Column(nullable = false)
    private String currency = "INR";
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;
    @Column(name = "discount_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal discountPct = BigDecimal.ZERO;
    @Column(name = "discount_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;
    @Column(name = "tax_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal taxPct = BigDecimal.ZERO;
    @Column(name = "tax_amount", nullable = false, precision = 18, scale = 2)
    private BigDecimal taxAmount = BigDecimal.ZERO;
    @Column(name = "shipping_charge", nullable = false, precision = 18, scale = 2)
    private BigDecimal shippingCharge = BigDecimal.ZERO;
    @Column(name = "tooling_charge", nullable = false, precision = 18, scale = 2)
    private BigDecimal toolingCharge = BigDecimal.ZERO;
    @Column(name = "packaging_charge", nullable = false, precision = 18, scale = 2)
    private BigDecimal packagingCharge = BigDecimal.ZERO;
    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal total = BigDecimal.ZERO;
    @Column(name = "estimated_cost", nullable = false, precision = 18, scale = 2)
    private BigDecimal estimatedCost = BigDecimal.ZERO;
    @Column(name = "valid_until")
    private LocalDate validUntil;
    @Column(name = "payment_terms_days")
    private Integer paymentTermsDays;
    @Column(name = "delivery_days")
    private Integer deliveryDays;
    @Column(name = "delivery_location")
    private String deliveryLocation;
    private String incoterms;
    @Column(name = "freight_responsibility")
    private String freightResponsibility = "SELLER";
    @Column(name = "packaging_instructions", length = 300)
    private String packagingInstructions;
    @Column(name = "terms_text", columnDefinition = "text")
    private String termsText;
    @Column(name = "revision_note", length = 500)
    private String revisionNote;
    @Column(name = "created_by")
    private UUID createdBy;
    @Column(name = "approved_by")
    private UUID approvedBy;
    @Column(name = "approved_at")
    private Instant approvedAt;
    @Column(name = "sent_at")
    private Instant sentAt;
    @Column(name = "decided_at")
    private Instant decidedAt;

    @Transient
    public BigDecimal marginPct() {
        if (total == null || total.signum() == 0) return BigDecimal.ZERO;
        return total.subtract(estimatedCost).multiply(BigDecimal.valueOf(100)).divide(total, 2, java.math.RoundingMode.HALF_UP);
    }
}
