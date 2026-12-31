package com.revcheck.product.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "materials")
public class Material extends TenantEntity {
    private String code;
    private String name;
    private String grade;
    private String specification;
    @Column(nullable = false)
    private String unit = "KG";
    @Column(name = "standard_cost", precision = 18, scale = 4)
    private BigDecimal standardCost;
    @Column(name = "density_kg_m3", precision = 12, scale = 4)
    private BigDecimal densityKgM3;
    @Column(columnDefinition = "text")
    private String notes;
}
