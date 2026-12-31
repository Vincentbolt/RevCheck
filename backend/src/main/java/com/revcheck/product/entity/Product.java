package com.revcheck.product.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "products")
public class Product extends TenantEntity {
    private String code;
    private String name;
    @Column(columnDefinition = "text")
    private String description;
    private String category;
    @Column(nullable = false)
    private String unit = "PCS";
    @Column(name = "material_id")
    private UUID materialId;
    @Column(name = "standard_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal standardCost = BigDecimal.ZERO; // material cost per unit
    @Column(name = "labour_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal labourCost = BigDecimal.ZERO;
    @Column(name = "machine_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal machineCost = BigDecimal.ZERO;
    @Column(name = "tooling_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal toolingCost = BigDecimal.ZERO;
    @Column(name = "packaging_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal packagingCost = BigDecimal.ZERO;
    @Column(name = "subcontract_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal subcontractCost = BigDecimal.ZERO;
    @Column(name = "overhead_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal overheadPct = BigDecimal.ZERO;
    @Column(name = "drawing_number")
    private String drawingNumber;
    @Column(name = "drawing_revision")
    private String drawingRevision;
    @Column(nullable = false)
    private String revision = "A";
    @Column(columnDefinition = "text")
    private String specification;
    @Column(length = 300)
    private String tolerances;
    private String finish;
    @Column(name = "min_order_qty", nullable = false, precision = 18, scale = 4)
    private BigDecimal minOrderQty = BigDecimal.ONE;
    @Column(nullable = false)
    private String status = "ACTIVE";
}
