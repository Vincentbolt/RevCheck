package com.revcheck.quotation.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "quotations")
public class Quotation extends TenantEntity {
    @Column(name = "customer_id", nullable = false)
    private UUID customerId;
    private String number;
    @Column(nullable = false)
    private String status = "DRAFT";
    @Column(nullable = false)
    private String currency = "INR";
    @Column(name = "current_version", nullable = false)
    private int currentVersion = 1;
    @Column(name = "target_margin_pct", precision = 6, scale = 2)
    private BigDecimal targetMarginPct;
    @Column(name = "created_by")
    private UUID createdBy;
}
