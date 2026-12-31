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
@Table(name = "webhook_deliveries")
public class WebhookDelivery extends TenantEntity {
    @Column(name = "endpoint_id", nullable = false)
    private java.util.UUID endpointId;
    @Column(nullable = false)
    private String event;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private JsonNode payload;
    @Column(nullable = false)
    private String status = "PENDING"; // PENDING, DELIVERED, FAILED
    @Column(nullable = false)
    private int attempts = 0;
    @Column(name = "response_code")
    private Integer responseCode;
    @Column(name = "error_message", length = 500)
    private String errorMessage;
    @Column(name = "next_retry_at")
    private Instant nextRetryAt;
    @Column(name = "delivered_at")
    private Instant deliveredAt;
}
