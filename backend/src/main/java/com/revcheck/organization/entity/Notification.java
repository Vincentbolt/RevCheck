package com.revcheck.organization.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "notifications")
public class Notification extends TenantEntity {
    private UUID userId;
    private String type;
    private String title;
    private String message;
    private String link;
    private Instant readAt;
}
