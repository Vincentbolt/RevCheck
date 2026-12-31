package com.revcheck.customer.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "customer_contacts")
public class CustomerContact extends BaseEntity {
    @Column(name = "customer_id", nullable = false)
    private java.util.UUID customerId;
    private String name;
    private String email;
    private String phone;
    private String designation;
    @Column(name = "is_primary", nullable = false)
    private boolean isPrimary = false;
}
