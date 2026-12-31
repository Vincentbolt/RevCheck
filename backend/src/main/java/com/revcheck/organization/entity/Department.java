package com.revcheck.organization.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "departments")
public class Department extends TenantEntity {
    private String code;
    private String name;
}
