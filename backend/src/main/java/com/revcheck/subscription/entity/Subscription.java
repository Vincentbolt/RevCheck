package com.revcheck.subscription.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "subscriptions")
public class Subscription extends TenantEntity {
    @Column(name = "plan_id", nullable = false)
    private java.util.UUID planId;
    @Column(nullable = false)
    private String status = "TRIALING";
    @Column(name = "billing_cycle", nullable = false)
    private String billingCycle = "MONTHLY";
    @Column(name = "current_period_start", nullable = false)
    private Instant currentPeriodStart = Instant.now();
    @Column(name = "current_period_end", nullable = false)
    private Instant currentPeriodEnd = Instant.now().plus(30, java.time.temporal.ChronoUnit.DAYS);
    @Column(name = "trial_ends_at")
    private Instant trialEndsAt;
    @Column(name = "reminder_days")
    private Integer reminderDays;
    @Column(name = "cancel_at_period_end", nullable = false)
    private boolean cancelAtPeriodEnd = false;
    @Column(name = "cancelled_at")
    private Instant cancelledAt;
    @Column(name = "external_ref")
    private String externalRef;
    @Column(name = "discount_code")
    private String discountCode;
    @Column(name = "next_plan_id")
    private java.util.UUID nextPlanId;
    @Column(name = "next_cycle")
    private String nextCycle;
}
