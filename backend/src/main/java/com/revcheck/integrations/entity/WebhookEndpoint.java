package com.revcheck.integrations.entity;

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
@Table(name = "webhook_endpoints")
public class WebhookEndpoint extends TenantEntity {
    @Column(nullable = false)
    private String url;
    @Column(nullable = false)
    private String secret;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private JsonNode events;
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;
}
