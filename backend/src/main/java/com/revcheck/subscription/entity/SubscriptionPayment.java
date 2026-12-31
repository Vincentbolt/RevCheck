package com.revcheck.subscription.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "subscription_payments")
public class SubscriptionPayment extends TenantEntity {
    @Column(name = "billing_record_id", nullable = false)
    private java.util.UUID billingRecordId;
    @Column(nullable = false)
    private String provider; // RAZORPAY, STRIPE, DEV
    @Column(name = "external_id")
    private String externalId;
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(nullable = false)
    private String status;
    @Column(name = "signature_verified", nullable = false)
    private boolean signatureVerified = false;
    @Column(name = "idempotency_key", nullable = false, unique = true)
    private String idempotencyKey;
}
