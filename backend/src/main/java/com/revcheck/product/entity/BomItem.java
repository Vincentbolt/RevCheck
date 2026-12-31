package com.revcheck.product.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "bom_items")
public class BomItem extends BaseEntity {
    @Column(name = "product_id", nullable = false)
    private UUID productId;
    @Column(name = "material_id")
    private UUID materialId;
    @Column(name = "component_id")
    private UUID componentId;
    @Column(nullable = false, precision = 18, scale = 4)
    private BigDecimal quantity;
    @Column(nullable = false)
    private String unit = "KG";
    private String notes;
    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;
}
