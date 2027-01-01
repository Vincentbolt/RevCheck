package com.revcheck.subscription.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "plans")
public class Plan extends BaseEntity {
    private String code;
    private String name;
    @Column(name = "price_inr", nullable = false, precision = 12, scale = 2)
    private BigDecimal priceInr = BigDecimal.ZERO;
    @Column(name = "price_usd", nullable = false, precision = 12, scale = 2)
    private BigDecimal priceUsd = BigDecimal.ZERO;
    @Column(name = "max_users", nullable = false)
    private int maxUsers;
    @Column(name = "monthly_orders", nullable = false)
    private int monthlyOrders = 0;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private JsonNode features;
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;
    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;
}
