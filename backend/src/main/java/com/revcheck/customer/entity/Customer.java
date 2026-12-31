package com.revcheck.customer.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Getter
@Setter
@Entity
@Table(name = "customers")
public class Customer extends TenantEntity {
    private String code;
    private String name;
    private String legalName;
    private String email;
    private String phone;
    private String website;
    private String taxId;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "billing_address", columnDefinition = "jsonb")
    private JsonNode billingAddress;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "shipping_address", columnDefinition = "jsonb")
    private JsonNode shippingAddress;
    @Column(nullable = false)
    private String currency = "INR";
    @Column(name = "payment_terms_days", nullable = false)
    private int paymentTermsDays = 30;
    @Column(nullable = false)
    private String status = "ACTIVE";
    @Column(columnDefinition = "text")
    private String notes;
}
