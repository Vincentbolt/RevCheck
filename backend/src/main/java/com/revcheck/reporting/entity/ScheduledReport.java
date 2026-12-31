package com.revcheck.reporting.entity;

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
@Table(name = "scheduled_reports")
public class ScheduledReport extends TenantEntity {
    @Column(name = "report_code", nullable = false)
    private String reportCode;
    private String name;
    @Column(nullable = false)
    private String format = "PDF";
    @Column(nullable = false)
    private String frequency = "MONTHLY";
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private JsonNode recipients;
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;
    @Column(name = "last_run_at")
    private Instant lastRunAt;
    @Column(name = "next_run_at")
    private Instant nextRunAt;
}
