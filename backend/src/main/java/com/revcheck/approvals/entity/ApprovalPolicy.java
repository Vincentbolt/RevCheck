package com.revcheck.approvals.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;

/** Organization-editable approval rule: condition on an entity attribute → ordered approver steps. */
@Getter
@Setter
@Entity
@Table(name = "approval_policies")
public class ApprovalPolicy extends TenantEntity {
    private String name;
    @Column(name = "entity_type", nullable = false)
    private String entityType; // ORDER, QUOTATION, CHANGE_REQUEST, DISCREPANCY
    @Column(name = "condition_field")
    private String conditionField;
    @Column(name = "condition_op")
    private String conditionOp; // GT, GTE, LT, LTE, EQ, IN
    @Column(name = "condition_value", precision = 18, scale = 6)
    private BigDecimal conditionValue;
    @Column(name = "condition_text")
    private String conditionText; // for EQ / IN against string attributes such as severity
    /** [{"role":"SALES_MANAGER","slaHours":48},{"role":"FINANCE_MANAGER","slaHours":24,"parallel":true}] */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private JsonNode steps;
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;
}
