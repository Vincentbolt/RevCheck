package com.revcheck.subscription.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "usage_counters")
public class UsageCounter extends TenantEntity {
    @Column(nullable = false, length = 7)
    private String period;
    @Column(nullable = false)
    private String metric;
    @Column(nullable = false)
    private int value = 0;
}
