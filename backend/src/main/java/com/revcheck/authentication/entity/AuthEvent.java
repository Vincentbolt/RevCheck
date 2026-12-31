package com.revcheck.authentication.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "auth_events")
public class AuthEvent extends BaseEntity {
    private UUID userId;
    private String email;
    private String eventType;
    private boolean success;
    private String ipAddress;
    private String details;
}
