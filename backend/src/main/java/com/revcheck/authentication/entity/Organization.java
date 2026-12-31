package com.revcheck.authentication.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "organizations")
public class Organization extends BaseEntity {
    private String name;
    @Column(nullable = false, unique = true)
    private String slug;
    @Column(nullable = false)
    private String industry = "PRECISION_MANUFACTURING";
    private String country;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(nullable = false)
    private String timezone = "Asia/Kolkata";
    @Column(name = "logo_key")
    private String logoKey;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private JsonNode settings = com.fasterxml.jackson.databind.node.NullNode.getInstance();
    @Column(name = "default_profit_margin_pct", nullable = false)
    private BigDecimal defaultProfitMarginPct = new BigDecimal("15.00");
    @Column(name = "preferred_uom")
    private String preferredUom;
    @Column(name = "employee_count")
    private String employeeCount;
    @Column(name = "monthly_order_volume")
    private String monthlyOrderVolume;
    @Column(name = "erp_software")
    private String erpSoftware;
    @Column(name = "accounting_software")
    private String accountingSoftware;
    @Column(name = "approval_hierarchy", nullable = false)
    private String approvalHierarchy = "ROLE_BASED";
    @Column(name = "onboarding_step", nullable = false)
    private String onboardingStep = "PROFILE";
    @Column(name = "onboarding_completed_at")
    private Instant onboardingCompletedAt;
    @Column(name = "is_demo", nullable = false)
    private boolean isDemo = false;
}
