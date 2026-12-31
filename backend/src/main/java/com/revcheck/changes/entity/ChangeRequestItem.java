package com.revcheck.changes.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "change_request_items")
public class ChangeRequestItem extends BaseEntity {
    @Column(name = "change_request_id", nullable = false)
    private UUID changeRequestId;
    @Column(nullable = false)
    private String category; // MACHINING, COATING, PACKAGING, INSPECTION, CERTIFICATION, TOOLING, ENGINEERING, DELIVERY, LOGISTICS, REWORK, OTHER
    @Column(nullable = false)
    private String description;
    @Column(nullable = false, precision = 18, scale = 4)
    private BigDecimal quantity = BigDecimal.ONE;
    @Column(name = "unit_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal unitCost = BigDecimal.ZERO;
    @Column(name = "total_cost", nullable = false, precision = 18, scale = 2)
    private BigDecimal totalCost = BigDecimal.ZERO;
    @Column(name = "charge_price", nullable = false, precision = 18, scale = 2)
    private BigDecimal chargePrice = BigDecimal.ZERO;
    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;
}
