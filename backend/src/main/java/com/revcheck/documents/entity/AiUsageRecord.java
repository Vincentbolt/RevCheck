package com.revcheck.documents.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "ai_usage_records")
public class AiUsageRecord extends TenantEntity {
    private String provider;
    private String model;
    private String operation;
    @Column(name = "tokens_in", nullable = false)
    private int tokensIn;
    @Column(name = "tokens_out", nullable = false)
    private int tokensOut;
    @Column(name = "cost_usd", nullable = false, precision = 12, scale = 6)
    private BigDecimal costUsd = BigDecimal.ZERO;
    @Column(name = "duration_ms")
    private Integer durationMs;
    @Column(nullable = false)
    private boolean success = true;
}
