package com.revcheck.integrations.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "integrations")
public class Integration extends TenantEntity {
    @Column(nullable = false)
    private String type; // WEBHOOK, REST_IMPORT, ODOO, ERPNEXT, OUTLOOK, GMAIL, ZOHO, TALLY, MRPEASY, SAP, NETSUITE, D365
    private String name;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private JsonNode config;
    @Column(nullable = false)
    private String status = "CONFIGURED"; // CONFIGURED, CONNECTED, DISABLED, ERROR
    @Column(name = "last_sync_at")
    private Instant lastSyncAt;
}
