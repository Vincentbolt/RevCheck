package com.revcheck.subscription.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
@Entity
@Table(name = "discount_codes")
public class DiscountCode extends BaseEntity {
    @Column(nullable = false, unique = true)
    private String code;
    @Column(nullable = false, precision = 6, scale = 2)
    private BigDecimal pct;
    @Column(name = "valid_from")
    private LocalDate validFrom;
    @Column(name = "valid_to")
    private LocalDate validTo;
    @Column(name = "max_uses")
    private Integer maxUses;
    @Column(name = "used_count", nullable = false)
    private int usedCount = 0;
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;
}
