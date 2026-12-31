package com.revcheck.verification.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "business_rules")
public class BusinessRule extends TenantEntity {
    private String code;
    private String name;
    @Column(nullable = false)
    private String category; // COMMERCIAL, TECHNICAL, OPERATIONAL, FINANCIAL
    @Column(length = 500)
    private String description;
    @Column(name = "field_name")
    private String fieldName;
    private String operator; // GT, GTE, LT, LTE, EQ, NEQ, CHANGED, REQUIRED, MATCHES
    @Column(name = "threshold_value", precision = 18, scale = 6)
    private BigDecimal thresholdValue;
    @Column(name = "tolerance_pct", precision = 8, scale = 4)
    private BigDecimal tolerancePct;
    @Column(nullable = false)
    private String severity = "MEDIUM";
    @Column(name = "approver_role")
    private String approverRole;
    @Column(name = "department_code")
    private String departmentCode;
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;
}
