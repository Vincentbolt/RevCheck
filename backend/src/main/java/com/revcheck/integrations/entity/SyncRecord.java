package com.revcheck.integrations.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "sync_records")
public class SyncRecord extends TenantEntity {
    @Column(name = "integration_id", nullable = false)
    private java.util.UUID integrationId;
    @Column(nullable = false)
    private String direction; // INBOUND, OUTBOUND
    @Column(name = "entity_type", nullable = false)
    private String entityType;
    @Column(name = "external_id")
    private String externalId;
    @Column(nullable = false)
    private String status; // SUCCESS, PARTIAL, FAILED
    @Column(name = "items_processed", nullable = false)
    private int itemsProcessed = 0;
    @Column(name = "error_message", length = 1000)
    private String errorMessage;
}
